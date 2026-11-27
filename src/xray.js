// Message X-ray: deterministic, on-device checks that need no AI.
//  - Link X-ray: where every link *really* goes, and the tricks it uses
//  - Invisible tricks: zero-width characters, bidi overrides, look-alike letters

// ---------- Look-alike letters (Unicode confusables → Latin) ----------
const CONFUSABLES = {
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s",
  "ԁ": "d", "ԛ": "q", "ԝ": "w", "һ": "h", "ӏ": "l", "к": "k", "м": "m", "т": "t", "в": "b", "н": "h",
  "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X",
  "α": "a", "ο": "o", "ν": "v", "ρ": "p", "τ": "t", "ι": "i", "κ": "k", "ε": "e", "Ο": "O", "Α": "A",
  "ı": "i", "ɡ": "g", "ո": "n", "ս": "u", "ⅼ": "l", "ℓ": "l", "０": "0", "１": "1",
};
const skeleton = (s) => [...s].map((c) => CONFUSABLES[c] ?? c).join("");
const hasConfusable = (s) => [...s].some((c) => c in CONFUSABLES);

// ---------- Punycode (RFC 3492) decoder, for xn-- hosts ----------
function punyDecode(label) {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const input = label.toLowerCase();
  const out = [];
  let i = 0, n = 128, bias = 72;
  const basic = input.lastIndexOf("-");
  for (let j = 0; j < Math.max(basic, 0); j++) out.push(input.charCodeAt(j));
  const digit = (c) => (c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base);
  const adapt = (delta, num, first) => {
    let k = 0;
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / num);
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length; ) {
    const oldi = i;
    for (let w = 1, k = base; ; k += base) {
      if (idx >= input.length) throw new Error("bad punycode");
      const d = digit(input.charCodeAt(idx++));
      i += d * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (d < t) break;
      w *= base - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
export const toUnicodeHost = (host) =>
  host.split(".").map((l) => {
    if (!l.startsWith("xn--")) return l;
    try { return punyDecode(l.slice(4)); } catch { return l; }
  }).join(".");

// ---------- Domain knowledge ----------
const MULTI_SUFFIX = /^(co|com|org|net|gov|ac|edu|or|ne|go)\.[a-z]{2}$/;
// The Trust Index (src/trust.js), once loaded: thousands of organisations, popular sites,
// the Public Suffix List and the person's own accounts. Without it, built-in rules apply.
let TRUST = null;
export const useTrust = (t) => { TRUST = t; };
export const trustLoaded = () => Boolean(TRUST);

export function registrable(host) {
  if (TRUST) return TRUST.registrable(host);
  const parts = host.toLowerCase().replace(/\.$/, "").split(".");
  if (parts.length <= 2) return parts.join(".");
  const last2 = parts.slice(-2).join(".");
  return MULTI_SUFFIX.test(last2) ? parts.slice(-3).join(".") : last2;
}

const BRANDS = {
  usps: ["usps.com"], ups: ["ups.com"], fedex: ["fedex.com"], dhl: ["dhl.com", "dhl.de", "dhl.co.uk"],
  royalmail: ["royalmail.com"], evri: ["evri.com"], dpd: ["dpd.com", "dpd.co.uk"],
  paypal: ["paypal.com", "paypal.me"], amazon: ["amazon.com", "amazon.co.uk", "amazon.de", "amazon.fr", "amazon.in", "amzn.to", "amazon.ca"],
  apple: ["apple.com", "icloud.com"], icloud: ["icloud.com"], microsoft: ["microsoft.com", "live.com", "office.com", "outlook.com"],
  office365: ["office.com", "microsoft.com"], outlook: ["outlook.com", "live.com"], netflix: ["netflix.com"],
  google: ["google.com", "goo.gl", "youtube.com", "g.co"], gmail: ["google.com"], facebook: ["facebook.com", "fb.com", "fb.me"],
  instagram: ["instagram.com"], whatsapp: ["whatsapp.com", "wa.me"], meta: ["meta.com", "facebook.com"],
  chase: ["chase.com"], wellsfargo: ["wellsfargo.com"], bankofamerica: ["bankofamerica.com", "bofa.com"], citi: ["citi.com", "citibank.com"],
  hsbc: ["hsbc.com", "hsbc.co.uk"], barclays: ["barclays.co.uk", "barclays.com"], santander: ["santander.co.uk", "santander.com"],
  coinbase: ["coinbase.com"], binance: ["binance.com"], irs: ["irs.gov"], hmrc: ["gov.uk"], dvla: ["gov.uk"],
  venmo: ["venmo.com"], cashapp: ["cash.app"], zelle: ["zellepay.com"], ebay: ["ebay.com", "ebay.co.uk"], steam: ["steampowered.com", "steamcommunity.com"],
  mtn: ["mtn.com", "mtn.com.gh", "mtn.ng"], vodafone: ["vodafone.com", "vodafone.co.uk"],
  // Fictional bank used only by Clarity's demo pages.
  meridiantrust: ["meridiantrust.example"],
};
const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly", "shorturl.at", "rb.gy", "t.ly", "tiny.cc", "s.id", "v.gd", "lnkd.in", "qrco.de", "bl.ink"]);
// Only endings that are overwhelmingly used for abuse. Common business endings
// (.shop, .online, .info, .live, .site, .store) are used by plenty of real shops.
const RISKY_TLDS = new Set(["top", "xyz", "icu", "click", "buzz", "rest", "cfd", "sbs", "monster", "zip", "mov", "cyou", "quest", "bond", "loan", "win"]);
const BAIT_WORDS = ["login", "log-in", "signin", "verify", "verification", "secure", "security", "account", "update", "unlock", "wallet", "support", "redeliver", "redelivery", "refund", "billing", "confirm", "suspend", "claim", "reward", "prize", "track", "tracking", "parcel", "delivery", "payment", "pay"];

// How brands are written in warnings.
const LABELS = { usps: "USPS", ups: "UPS", dhl: "DHL", hsbc: "HSBC", hmrc: "HMRC", dvla: "DVLA", irs: "IRS", mtn: "MTN", paypal: "PayPal", icloud: "iCloud",
  office365: "Office 365", wellsfargo: "Wells Fargo", bankofamerica: "Bank of America", royalmail: "Royal Mail", cashapp: "Cash App", ebay: "eBay",
  fedex: "FedEx", whatsapp: "WhatsApp", coinbase: "Coinbase", meridiantrust: "Meridian Trust Bank" };
const brandLabel = (b) => LABELS[b] || b.charAt(0).toUpperCase() + b.slice(1);

// Words scammers glue onto a brand name: paypalsecure, appleid, netflixhelp.
const GLUE_WORDS = [...BAIT_WORDS, "id", "help", "service", "services", "center", "centre", "team", "alert", "alerts", "notice", "care", "online", "web", "app", "member", "members", "auth"];

const DEHOMOGLYPH = (s) => s.replace(/rn/g, "m").replace(/vv/g, "w").replace(/0/g, "o").replace(/1/g, "l").replace(/3/g, "e").replace(/5/g, "s").replace(/\$/g, "s");

function lev(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

// ---------- Link X-ray ----------
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+|(?<![@\w.-])(?:[\p{L}\p{N}-]+\.)+(?:[a-z]{2,24}|xn--[a-z0-9-]+)(?::\d+)?(?:\/[^\s<>"'`]*)?/giu;

/** Find links in text, including bare domains like "paypal-help.top/login". */
export function findLinks(text) {
  const seen = new Set();
  const out = [];
  for (const m of String(text).matchAll(URL_RE)) {
    const raw = m[0].replace(/[.,;:!?)\]}'"]+$/, "");
    const host = raw.replace(/^https?:\/\//i, "").split(/[/?#:]/)[0];
    // Bare "words.like.this" must end in a plausible TLD to count as a link.
    if (!/^https?:|^www\./i.test(raw) && !/\.(?:[a-z]{2,3}|xn--[a-z0-9-]+|top|xyz|icu|click|link|live|shop|online|site|info|store|app|dev|io|me|ly|gl|co)$/i.test(host)) continue;
    if (/^\d+(\.\d+)*$/.test(host) && !/^https?:/i.test(raw)) continue; // "1.99" is a price, not an IP
    if (seen.has(raw.toLowerCase())) continue;
    seen.add(raw.toLowerCase());
    out.push(raw);
  }
  return out;
}

/** Explain where a link really goes and what tricks it uses. */
export function analyzeLink(raw) {
  const findings = [];
  const add = (level, text) => findings.push({ level, text });
  const href = /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  let url;
  try { url = new URL(href); } catch { return { raw, host: raw, real: raw, risk: "medium", findings: [{ level: "medium", text: "This link is malformed, which is unusual for a genuine company." }] }; }

  const asciiHost = url.hostname.toLowerCase();
  // What the person actually saw in the message (may contain look-alike letters).
  const writtenHost = raw.replace(/^https?:\/\//i, "").replace(/^[^@/]*@/, "").split(/[/?#:]/)[0];
  const unicodeHost = toUnicodeHost(asciiHost);
  const real = registrable(asciiHost);
  const realLabel = real.split(".")[0];
  const tld = asciiHost.split(".").pop();

  if (url.username || /^[^/]*@/.test(raw.replace(/^https?:\/\//i, ""))) {
    add("high", `Decoy before "@": everything before the @ is ignored. This link really opens ${real}.`);
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(asciiHost) || asciiHost.startsWith("[")) {
    add("high", "Goes to a bare IP address instead of a company website. Genuine companies don't do this.");
  }
  const lookalikeSource = hasConfusable(writtenHost) ? writtenHost : hasConfusable(unicodeHost) ? unicodeHost : null;
  if (lookalikeSource || asciiHost.includes("xn--")) {
    const sk = skeleton(lookalikeSource || unicodeHost);
    add("high", `Look-alike letters: it's written to look like "${sk}", but uses foreign characters that make it a different website.`);
  }
  if (SHORTENERS.has(real) || SHORTENERS.has(asciiHost)) {
    add("medium", "Shortened link: it hides where it really goes. Don't open it unless you trust the sender.");
  }

  // Brand impersonation. A brand counts only when it appears in the DOMAIN NAME
  // (not the page path: news.example/apple-results is fine) and either as a whole
  // word (usps-redeliver.com) or glued to a bait word (paypalsecure.com). Words that
  // merely start with a brand (applebees, steamboat, citizen, metallica) are fine.
  const hostTokens = skeleton(unicodeHost).toLowerCase().replace(/\.[^.]+$/, "").split(/[^a-z0-9]+/).filter(Boolean);
  const glued = (t, brand) => t.startsWith(brand) && (GLUE_WORDS.some((w) => t.slice(brand.length) === w || t.slice(brand.length).startsWith(w)) || /^\d+$/.test(t.slice(brand.length)));
  const pathWords = decodeURIComponent(url.pathname).toLowerCase().split(/[^a-z0-9]+/);
  for (const [brand, official] of Object.entries(BRANDS)) {
    const isOfficial = official.some((d) => real === d || asciiHost.endsWith("." + d) || asciiHost === d);
    if (isOfficial) continue;
    const inHost = hostTokens.some((t) => t === brand || (brand.length >= 4 && glued(t, brand)));
    // Typosquats: look-alike swaps (paypa1, arnazon, g00gle) or one missing/extra letter (paypl, gooogle).
    const typo = !inHost && realLabel.length >= 4 && realLabel !== brand && (
      DEHOMOGLYPH(realLabel) === brand ||
      (brand.length >= 5 && Math.abs(realLabel.length - brand.length) === 1 && lev(realLabel, brand) === 1)
    );
    if (inHost || typo) {
      add("high", `Pretends to be ${brandLabel(brand)}: the real website is ${real}, not ${official[0]}.`);
      break;
    }
    // A brand in the path of an unknown site only matters next to login/payment words (evil.top/paypal/login).
    if (pathWords.includes(brand) && pathWords.some((w) => ["login", "signin", "verify", "account", "secure", "billing", "payment", "update"].includes(w))) {
      add("medium", `Uses ${brandLabel(brand)}'s name in the address, but the real website is ${real}.`);
      break;
    }
  }

  // Organisations from the Trust Index (thousands of banks and services worldwide, plus your own accounts).
  if (TRUST && !findings.some((f) => f.level === "high")) {
    const o = TRUST.linkBrand(asciiHost);
    if (o) add("high", `Pretends to be ${o.name}: the real website is ${real}, not ${o.official}.`);
    else if (TRUST.isFreeHost(asciiHost) && BAIT_WORDS.some((w) => (asciiHost + url.pathname).toLowerCase().includes(w))) {
      add("medium", "Hosted on a free website builder. Real banks and services never ask you to sign in or pay on one of these.");
    }
  }
  const knownGood = Object.values(BRANDS).flat().some((d) => real === d) || Boolean(TRUST?.isPopular(real));
  if (RISKY_TLDS.has(tld)) add("medium", `Ends in ".${tld}", an ending scammers use a lot because it's cheap and anonymous.`);
  const hostWords = asciiHost.split(/[.-]/);
  const bait = BAIT_WORDS.filter((w) => hostWords.includes(w));
  if (!knownGood && !findings.some((f) => f.level === "high")) {
    if (bait.length >= 2 || (bait.length && findings.length)) add("medium", `Uses bait words in the address (${bait.slice(0, 3).join(", ")}) to look official.`);
  }
  const sub = asciiHost.split(".").length - real.split(".").length;
  if (sub >= 3) add("medium", "Has an unusually long chain of sub-addresses, often used to bury the real domain.");
  const nested = [...url.searchParams.values()].find((v) => /^https?:\/\//i.test(v) || /^https?%3A/i.test(v));
  if (nested) {
    let to = nested;
    try { to = registrable(new URL(decodeURIComponent(nested)).hostname); } catch { /* keep raw */ }
    add("medium", `Redirects you onward to another website: ${to}.`);
  }
  if (url.protocol === "http:" && /^https?:/i.test(raw)) add("low", "Not encrypted (http, not https). Never type passwords or card details here.");

  const risk = findings.some((f) => f.level === "high") ? "high" : findings.some((f) => f.level === "medium") ? "medium" : "low";
  return { raw, host: unicodeHost, real, risk, findings };
}

// ---------- Invisible tricks ----------
// Everyday text is full of harmless invisible characters: soft hyphens in copied
// emails, emoji joiners (family emoji), and left-to-right marks that WhatsApp and
// right-to-left languages add. Only flag the actual tricks:
//  - zero-width spaces hidden INSIDE a word (to split "pay pal" past spam filters)
//  - bidi override/embedding characters (U+202A to U+202E), which can reverse how a
//    link or file name is displayed ("invoice[U+202E]fdp.exe" shows as "invoiceexe.pdf")
const STRIP = /[\u200B-\u200F\u2060\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]/g;
const HIDDEN_IN_WORD = /[\p{L}\p{N}][\u200B\u200C\u2060\uFEFF]+[\p{L}\p{N}]/gu;
const OVERRIDE = /[\u202A-\u202E]/g;

/** Find characters people can't see, and words that mix alphabets to look familiar. */
export function findInvisible(text) {
  const s = String(text);
  const findings = [];
  const hidden = s.match(HIDDEN_IN_WORD)?.length || 0;
  const overrides = s.match(OVERRIDE)?.length || 0;
  if (hidden) findings.push({ level: "high", text: `${hidden} invisible character${hidden > 1 ? "s" : ""} hidden inside words. Scammers use these to slip past spam filters.` });
  if (overrides) findings.push({ level: "high", text: `${overrides} hidden direction-reversing character${overrides > 1 ? "s" : ""}. These can make a link or file name display differently from what it really is.` });
  const mixed = new Set();
  for (const w of s.replace(STRIP, "").match(/[\p{L}\p{N}]+/gu) || []) {
    if (w.length >= 3 && /[A-Za-z]/.test(w) && hasConfusable(w)) mixed.add(w);
  }
  for (const w of mixed) {
    findings.push({ level: "high", text: `"${w}" mixes alphabets: it reads as "${skeleton(w)}", but some letters are foreign look-alikes.` });
  }
  return { findings, cleaned: s.replace(STRIP, "") };
}

/** Full X-ray of a message. */
export function xray(text) {
  const invisible = findInvisible(text);
  const links = findLinks(text).map(analyzeLink);
  const risk = [...invisible.findings, ...links.flatMap((l) => l.findings)].some((f) => f.level === "high") ? "high"
    : links.some((l) => l.risk === "medium") ? "medium" : "low";
  return { links, invisible: invisible.findings, cleaned: invisible.cleaned, risk };
}

/** Plain-language facts from the X-ray for the AI to weigh: warnings AND reassurance. */
export function xrayNotes(xr) {
  const notes = [];
  for (const l of xr.links) {
    const warn = l.findings.filter((f) => f.level !== "low");
    if (warn.length) notes.push(...warn.map((f) => `Link ${l.raw}: ${f.text}`));
  }
  const clean = xr.links.filter((l) => !l.findings.some((f) => f.level !== "low"));
  if (clean.length) notes.push(`${clean.length === xr.links.length ? "All links" : "These links"} were checked and show no signs of a fake site: ${[...new Set(clean.map((l) => l.real))].join(", ")}.`);
  if (!xr.links.length) notes.push("The message contains no links.");
  notes.push(...xr.invisible.map((f) => f.text));
  if (!xr.invisible.length) notes.push("No hidden characters or look-alike letters were found.");
  return notes;
}

// ---------- Page claims (Live Shield) ----------
// What sites call themselves on their own pages. A page whose title, heading or logo
// names one of these, while its address isn't the brand's, is pretending.
const BRAND_NAMES = {
  usps: ["usps", "united states postal service", "u.s. postal service"], paypal: ["paypal"], amazon: ["amazon"],
  apple: ["apple id", "apple account", "icloud"], microsoft: ["microsoft account", "microsoft 365", "office 365", "outlook"],
  netflix: ["netflix"], google: ["google account"], gmail: ["gmail"], facebook: ["facebook"], instagram: ["instagram"],
  whatsapp: ["whatsapp"], chase: ["chase bank", "chase online"], wellsfargo: ["wells fargo"], bankofamerica: ["bank of america"],
  hsbc: ["hsbc"], barclays: ["barclays"], santander: ["santander"], coinbase: ["coinbase"], binance: ["binance"],
  dhl: ["dhl"], fedex: ["fedex"], royalmail: ["royal mail"], hmrc: ["hmrc"], irs: ["internal revenue service"],
  ebay: ["ebay"], steam: ["steam community", "steampowered"], venmo: ["venmo"], cashapp: ["cash app"], mtn: ["mtn momo", "mtn mobile money"],
};
// Fictional brand used only by Clarity's own demo pages (never a real company).
const DEMO_BRANDS = { "Meridian Trust Bank": { names: ["meridian trust bank"], official: ["meridiantrust.example"] } };

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Does the page claim to be a brand its address doesn't belong to?
 * @param texts the page's own identity text: title, main headings, logo alt text
 * @returns {{ brand, official, real } | null}
 */
export function pageClaim(texts, host) {
  // The Trust Index decides first; the built-in list of famous brands can still turn a warning into a block.
  const fromIndex = TRUST ? TRUST.checkPage(texts, host) : null;
  if (fromIndex?.level === "block") return fromIndex;
  const builtIn = pageClaimBuiltIn(texts, host);
  if (builtIn) return builtIn;
  return fromIndex?.level === "warn" ? fromIndex : null;
}

function pageClaimBuiltIn(texts, host) {
  const hay = " " + texts.filter(Boolean).join(" \n ").toLowerCase() + " ";
  const h = String(host).toLowerCase();
  const real = registrable(h);
  const owns = (domains) => domains.some((d) => real === d || h === d || h.endsWith("." + d));
  const named = (names) => names.some((n) => new RegExp(`(^|[^a-z0-9])${escRe(n)}([^a-z0-9]|$)`).test(hay));
  for (const [display, b] of Object.entries(DEMO_BRANDS)) {
    if (named(b.names) && !owns(b.official)) return { level: "block", brand: display, official: b.official[0], real };
  }
  for (const [key, names] of Object.entries(BRAND_NAMES)) {
    const official = BRANDS[key];
    if (!official || !named(names)) continue;
    if (owns(official)) return null;
    return { level: "block", brand: brandLabel(key), official: official[0], real };
  }
  return null;
}
