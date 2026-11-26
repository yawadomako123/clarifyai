// The Privacy Shield: masks personal details on this device before any text
// can reach a model that might run in the cloud, and restores them locally
// in the answers. Step 1 is deterministic regex. Step 2 (in ai.js) asks the
// on-device model to find names, addresses and IDs that regex can't catch.

const PATTERNS = [
  { type: "EMAIL", re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: "CARD", re: /\b(?:\d[ -]?){12,18}\d\b/g, check: (m) => luhn(m.replace(/\D/g, "")) },
  { type: "IBAN", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g },
  { type: "SSN", re: /\b\d{3}-\d{2}-\d{4}\b/g },
  {
    type: "PHONE",
    re: /(?<![\w$£€.,])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}[\s.-]\d{3,4}(?:[\s.-]\d{2,4})?\b/g,
    check: (m) => m.replace(/\D/g, "").length >= 9,
  },
  // Member / policy / reference IDs: 8+ chars mixing letters with at least 4 digits.
  { type: "ID", re: /\b(?=(?:[A-Z]*\d){4})(?=[A-Z0-9]*[A-Z])[A-Z0-9]{8,}\b/g },
  { type: "ACCOUNT", re: /\b\d{8,}\b/g },
  // Street addresses: "22 Elm Street, Apt 4B", "1600 Main Ave", "5 Rue de la Paix"
  {
    type: "ADDRESS",
    re: /\b\d{1,5}[A-Za-z]?\s+(?:[A-Z][\w'.-]*\s+){0,3}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl|Terrace|Close|Crescent|Square|Sq)\b\.?(?:,?\s*(?:Apt|Apartment|Suite|Unit|Flat|#)\.?\s*[\w-]+)?/g,
  },
];

// Names in the places letters put them: greetings, sign-offs and labelled fields.
const NAME = String.raw`[A-ZÀ-Ý][a-zà-ÿ'’-]+(?: [A-ZÀ-Ý][a-zà-ÿ'’-]+){0,2}`;
const NAME_PATTERNS = [
  new RegExp(String.raw`(?<=\b(?:Dear|Hi|Hello|Hey|Estimad[oa]s?|Querid[oa]s?|Cher|Chère|Liebe[r]?|Hola)\s+)(?!Sir\b|Madam\b|Customer\b|Parents?\b|padres\b|All\b|Team\b)${NAME}`, "g"),
  new RegExp(String.raw`(?<=\b(?:Member|Patient|Name|Tenant|Customer|Account holder|Insured|Student|Employee)\s*:\s*)${NAME}`, "g"),
  // Sign-off on one line, name on the next: "Regards,\nJames Whitaker"
  new RegExp(String.raw`(?<=\b(?:Regards|Sincerely|Thanks|Thank you|Best|Cheers|Yours(?: truly| faithfully| sincerely)?|Atentamente|Saludos|Cordialement|Mit freundlichen Grüßen)[,!.]?\s*\n\s*)${NAME}`, "g"),
];

function luhn(digits) {
  if (digits.length < 13) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = +digits[i];
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class Shield {
  constructor() {
    this.map = new Map(); // placeholder -> original
    this.reverse = new Map(); // original -> placeholder
    this.counts = {};
  }

  placeholder(type, original) {
    const key = original.trim();
    if (this.reverse.has(key)) return this.reverse.get(key);
    this.counts[type] = (this.counts[type] || 0) + 1;
    const ph = `[${type}_${this.counts[type]}]`;
    this.map.set(ph, key);
    this.reverse.set(key, ph);
    return ph;
  }

  /** Regex pass. Returns masked text. */
  maskPatterns(text) {
    let out = text;
    for (const { type, re, check } of PATTERNS) {
      out = out.replace(re, (m) => {
        if (/^\[[A-Z]+_\d+\]$/.test(m)) return m;
        if (check && !check(m)) return m;
        return this.placeholder(type, m);
      });
    }
    // Names found by position, then every other mention of the same name.
    const names = new Set();
    for (const re of NAME_PATTERNS) for (const m of out.matchAll(re)) names.add(m[0].trim());
    return this.maskEntities(out, [...names].map((text) => ({ text, type: "NAME" })));
  }

  /** Mask entities found by the on-device model. */
  maskEntities(text, entities = []) {
    let out = text;
    const sorted = [...entities]
      .filter((e) => e && typeof e.text === "string" && e.text.trim().length > 1)
      .sort((a, b) => b.text.length - a.text.length);
    for (const e of sorted) {
      const value = e.text.trim();
      if (/^\[[A-Z]+_\d+\]$/.test(value)) continue;
      const re = new RegExp(`(?<![\\w])${escapeRe(value)}(?![\\w])`, "g");
      if (!re.test(out)) continue;
      const ph = this.placeholder(normalizeType(e.type), value);
      out = out.replace(re, ph);
    }
    return out;
  }

  /** Put real values back into any string / array / object returned by a model.
   *  Tolerates models that drop the brackets ("NAME_1") or add spaces ("[ NAME_1 ]"). */
  restore(value) {
    if (typeof value === "string") {
      return value.replace(/\[\s*([A-Z]+)_(\d+)\s*\]|\b([A-Z]+)_(\d+)\b/g, (m, t1, n1, t2, n2) => {
        const key = `[${t1 || t2}_${n1 || n2}]`;
        return this.map.get(key) ?? m;
      });
    }
    if (Array.isArray(value)) return value.map((v) => this.restore(v));
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, this.restore(v)]));
    }
    return value;
  }

  get items() {
    return [...this.map.entries()].map(([placeholder, original]) => ({
      placeholder,
      original,
      type: placeholder.slice(1).split("_")[0],
    }));
  }
}

function normalizeType(t = "") {
  const s = String(t).toUpperCase();
  if (s.includes("ADDR")) return "ADDRESS";
  if (s.includes("BIRTH") || s.includes("DOB")) return "DOB";
  if (s.includes("ID") || s.includes("NUMBER")) return "ID";
  return "NAME";
}
