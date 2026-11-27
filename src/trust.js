// Clarity Trust Index runtime: who is a page or link claiming to be, and is it really them?
// Built from public data (Wikidata organisations with official websites, the Public
// Suffix List, Tranco popular sites) plus the person's own "My banks and accounts".
// Everything runs on the device; nothing about the pages you visit is sent anywhere.

// Free website builders and hosting: real banks and services never ask for a password here.
export const FREE_HOSTS = [
  "wixsite.com", "wix.com", "weebly.com", "wordpress.com", "blogspot.com", "github.io", "gitlab.io", "firebaseapp.com", "web.app",
  "netlify.app", "vercel.app", "pages.dev", "workers.dev", "herokuapp.com", "glitch.me", "repl.co", "replit.app", "000webhostapp.com",
  "ngrok.io", "ngrok-free.app", "square.site", "godaddysites.com", "webflow.io", "framer.app", "framer.website", "carrd.co", "my.canva.site",
  "notion.site", "sites.google.com", "forms.gle", "typeform.com", "jotform.com", "surge.sh", "onrender.com", "fly.dev", "azurewebsites.net",
  "web.core.windows.net", "s3.amazonaws.com", "storage.googleapis.com", "ipfs.io", "dweb.link", "mystrikingly.com", "site123.me", "jimdosite.com",
];
// Single words that are too common to mean a specific organisation on their own.
const COMMON = new Set(["first", "capital", "citizens", "national", "united", "standard", "premier", "union", "access", "global", "central", "summit",
  "pioneer", "heritage", "liberty", "trust", "security", "guaranty", "frontier", "alliance", "unity", "prime", "apex", "vision", "horizon", "mercury",
  "atlas", "orient", "pacific", "atlantic", "eastern", "western", "northern", "southern", "metro", "city", "state", "community", "people", "peoples",
  "home", "family", "star", "sun", "royal", "crown", "imperial", "empire", "golden", "silver", "diamond", "platinum", "express", "direct", "online",
  "mobile", "digital", "smart", "money", "cash", "pay", "post", "mail", "telecom", "energy", "power", "water", "insurance", "bank", "credit", "finance", "group", "partner",
  "financial", "investment", "savings", "mutual", "cooperative", "federal", "general", "international", "world", "universal", "max", "plus", "one", "hello",
  // Everyday words that are also brands: matched by their web address instead of page text.
  "amazon", "orange", "three", "apple", "target", "chase", "discover", "ally", "current", "chime", "wise"]);
// Domain endings scammers favour: a brand's exact name on one of these is not the brand.
const RISKY_ENDINGS = new Set(["top", "xyz", "icu", "click", "buzz", "rest", "cfd", "sbs", "monster", "zip", "mov", "cyou", "quest", "bond", "loan", "win", "live", "online", "site", "support", "info", "shop", "store", "link"]);
const LEGAL = /\b(plc|ltd|limited|inc|incorporated|llc|corp|corporation|company|co|sa|ag|nv|bv|gmbh|holdings?|the)\b/g;
const GLUE = ["login", "signin", "secure", "security", "verify", "verification", "account", "accounts", "update", "online", "support", "help", "service",
  "services", "id", "auth", "alert", "alerts", "notice", "billing", "payment", "pay", "refund", "claim", "reward", "bonus", "web", "app", "portal", "mobile",
  "customer", "care", "team", "center", "centre", "unlock", "access"];

export const normName = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
  .replace(/[^a-z0-9 ]+/g, " ").replace(LEGAL, " ").replace(/\s+/g, " ").trim();

export function makeRegistrable(rules) {
  const exact = new Set(), wild = new Set(), except = new Set();
  for (const r of rules) {
    if (r.startsWith("!")) except.add(r.slice(1));
    else if (r.startsWith("*.")) wild.add(r.slice(2));
    else exact.add(r);
  }
  return (host) => {
    const parts = String(host).toLowerCase().replace(/\.$/, "").split(".").filter(Boolean);
    for (let i = 0; i < parts.length; i++) {
      const cand = parts.slice(i).join(".");
      if (except.has(cand)) return cand;
      const rest = parts.slice(i + 1).join(".");
      if (exact.has(cand) || (rest && wild.has(rest))) return i === 0 ? cand : parts.slice(i - 1).join(".");
    }
    return parts.slice(-2).join(".");
  };
}

const push = (map, k, v) => { const a = map.get(k); if (a) { if (!a.includes(v)) a.push(v); } else map.set(k, [v]); };
const labelOf = (registrable) => String(registrable).split(".")[0];

/**
 * @param index the parsed trust-index.json
 * @param opts.mine [{ name, domain }] the person's own banks and accounts
 */
export function createTrust(index, { mine = [] } = {}) {
  const registrable = makeRegistrable(index.psl);
  const popular = new Set(index.popular);
  // The best-known site for each address name ("ubuntu" -> ubuntu.com), to spot ambiguous names.
  const popularByLabel = new Map();
  const tokenCount = new Map();
  for (const d of index.popular) {
    const l = labelOf(d);
    if (!popularByLabel.has(l)) popularByLabel.set(l, d);
    for (const t of l.split("-")) tokenCount.set(t, (tokenCount.get(t) || 0) + 1);
  }
  const everydayWord = (label, org) => (tokenCount.get(label) || 0) >= 3 && org.links < 30;
  const orgs = index.orgs.map(([names, domains, kind, cc, links]) => ({ name: names[0], names, domains, kind, cc, links }));
  const byName = new Map();
  const byLabel = new Map();
  const byDomain = new Map();
  orgs.forEach((o, i) => {
    for (const n of o.names) {
      const k = normName(n);
      const words = k.split(" ").filter(Boolean);
      if (!k || (words.length === 1 && (k.length < 5 || COMMON.has(k) || o.links < 4)) || (words.length > 1 && k.length < 7)) continue;
      // "First National Bank": too generic to mean one organisation, unless it is famous ("Standard Bank").
      if (words.length > 1 && words.every((w) => COMMON.has(w)) && o.links < 20) continue;
      push(byName, k, i);
    }
    for (const d of o.domains) {
      push(byDomain, d, i);
      const l = labelOf(d);
      if (l.length < 5 || COMMON.has(l)) continue;
      push(byLabel, l, i);
      if (l.includes("-")) push(byLabel, l.replace(/-/g, ""), i);
    }
  });
  const myAccounts = mine.filter((m) => m?.name && m?.domain).map((m) => ({ name: m.name, key: normName(m.name), domain: registrable(m.domain.replace(/^https?:\/\//, "").split("/")[0]) }));

  const reg = (host) => registrable(host) || String(host);
  const isPopular = (host) => popular.has(reg(host));
  const isFreeHost = (host) => { const h = String(host).toLowerCase(); return FREE_HOSTS.some((f) => h === f || h.endsWith("." + f)); };
  const owns = (o, host) => { const r = reg(host); return o.domains.some((d) => d === r || String(host).toLowerCase().endsWith("." + d)); };
  const related = (o, host) => { const l = labelOf(reg(host)); return o.domains.some((d) => labelOf(d) === l); };

  /** Organisations named in the text (title, headings, logo text). Longest names first. */
  function orgsInText(texts) {
    const words = normName(texts.filter(Boolean).join(" \n ")).split(" ").filter(Boolean);
    const spans = []; // [start, end) of each match, longest first
    const found = new Map();
    for (let n = 10; n >= 1; n--) {
      for (let i = 0; i + n <= words.length; i++) {
        const hits = byName.get(words.slice(i, i + n).join(" "));
        if (!hits) continue;
        if (spans.some(([a, b]) => i >= a && i + n <= b)) continue; // inside a longer name: the longer one wins
        spans.push([i, i + n]);
        const k = words.slice(i, i + n).join(" ");
        for (const idx of hits) if (!found.has(idx)) found.set(idx, k);
      }
    }
    return [...found].map(([idx, matched]) => ({ org: orgs[idx], matched })).sort((a, b) => b.matched.length - a.matched.length || b.org.links - a.org.links);
  }

  /**
   * Is this sign-in page who it says it is?
   * @returns {{ level: 'block'|'warn'|'ok', brand?, official?, real, reason? }}
   */
  function checkPage(texts, host) {
    const real = reg(host);
    const text = " " + normName(texts.filter(Boolean).join(" ")) + " ";
    for (const m of myAccounts) {
      if (m.key && text.includes(" " + m.key + " ") && real !== m.domain && !String(host).endsWith("." + m.domain)) {
        return { level: "block", brand: m.name, official: m.domain, real, reason: "mine" };
      }
    }
    let claims = orgsInText(texts);
    if (!claims.length) return { level: "ok", real };
    if (claims.some((c) => owns(c.org, host))) return { level: "ok", real };
    const top0 = claims.at(0).org;
    if (claims.some((c) => related(c.org, host))) return { level: "warn", brand: top0.name, official: top0.domains[0], real, reason: "related" };
    // The page's own address spells its name ("metrocitybank.com" -> "Metro City Bank"). A claim inside that
    // longer name is the page's own business. An exact match only counts for lesser-known names on normal endings.
    const own = labelOf(real).replace(/-/g, "");
    const ending = real.slice(real.lastIndexOf(".") + 1);
    const words = text.trim().split(" ");
    let ownName = "";
    for (let i = 0; i < words.length && !ownName; i++) {
      for (let n = 1; n <= 8 && i + n <= words.length; n++) if (words.slice(i, i + n).join("") === own) { ownName = words.slice(i, i + n).join(" "); break; }
    }
    if (ownName) {
      claims = claims.filter((c) => {
        const inside = (" " + ownName + " ").includes(" " + c.matched + " ");
        if (inside && ownName.length > c.matched.length) return false;
        if (inside && c.org.links < 30 && !RISKY_ENDINGS.has(ending) && !isFreeHost(host)) return false;
        return true;
      });
      if (!claims.length) return { level: "ok", real };
    }
    const top = claims.at(0).org;
    if (isFreeHost(host)) return { level: "block", brand: top.name, official: top.domains[0], real, reason: "free-host" };
    // Names shared by many organisations ("Raiffeisenbank") are too ambiguous to block on.
    if ((byName.get(claims.at(0).matched) || []).length >= 3) return { level: "warn", brand: top.name, official: top.domains[0], real, reason: "ambiguous" };
    // A famous brand's exact name on a country ending (citibank.com.tr) is often a regional site.
    const cc = /^[a-z]{2}$/.test(ending) && ending !== "co";
    if (ownName && claims.some((c) => c.matched === ownName) && cc && !RISKY_ENDINGS.has(ending)) return { level: "warn", brand: top.name, official: top.domains[0], real, reason: "regional" };
    if (claims.some((c) => related(c.org, host))) return { level: "warn", brand: top.name, official: top.domains[0], real, reason: "related" };
    if (isPopular(host)) return { level: "warn", brand: top.name, official: top.domains[0], real, reason: "popular" };
    return { level: "block", brand: top.name, official: top.domains[0], real, reason: "claim" };
  }

  /** Does this link's address pretend to be a known organisation (gcbbank-secure.top)? */
  function linkBrand(host) {
    const h = String(host).toLowerCase();
    const real = reg(h);
    if (isPopular(h) && !isFreeHost(h)) return null;
    const suffix = real.slice(labelOf(real).length + 1);
    const tokens = h.slice(0, h.length - suffix.length - 1).split(/[.-]/).filter(Boolean);
    for (const m of myAccounts) {
      const l = labelOf(m.domain);
      if (l.length >= 4 && real !== m.domain && tokens.some((t) => t === l || (t.startsWith(l) && GLUE.some((g) => t.slice(l.length).startsWith(g))))) {
        return { name: m.name, official: m.domain, mine: true };
      }
    }
    const ending = real.slice(real.lastIndexOf(".") + 1);
    // Consider single tokens and joined neighbours ("credit-suisse", "creditsuisse").
    const cands = [...tokens];
    for (let i = 0; i + 1 < tokens.length; i++) cands.push(tokens.slice(i, i + 2).join("-"), tokens.slice(i, i + 2).join(""));
    for (let i = 0; i + 2 < tokens.length; i++) cands.push(tokens.slice(i, i + 3).join("-"), tokens.slice(i, i + 3).join(""));
    for (const t of cands) {
      const exactHits = byLabel.get(t) || [];
      let hits = exactHits;
      if (!hits.length) {
        for (const g of GLUE) {
          if (t.length > g.length + 4 && t.endsWith(g)) { hits = byLabel.get(t.slice(0, -g.length)) || []; if (hits.length) break; }
          if (t.length > g.length + 4 && t.startsWith(g)) { hits = byLabel.get(t.slice(g.length)) || []; if (hits.length) break; }
        }
      }
      for (const idx of hits) {
        const o = orgs[idx];
        if (owns(o, h)) continue;
        if (everydayWord(t, o)) continue;
        // The brand's exact name on another ending (check24.net vs check24.de) is usually the brand itself,
        // unless the ending is a scam favourite or a free website builder.
        if (labelOf(real).replace(/-/g, "") === t.replace(/-/g, "") && !RISKY_ENDINGS.has(ending) && !isFreeHost(h)) continue;
        // Ambiguous: the name is also a famous site that belongs to a different organisation.
        const famous = popularByLabel.get(t) || popularByLabel.get(labelOf(o.domains[0]));
        if (famous && !o.domains.includes(famous) && (byDomain.get(famous) || []).some((j) => j !== idx)) continue;
        // A brand inside a longer address ("sunrise-and-sunset") only counts next to a bait word ("rabobank-verify").
        const whole = labelOf(real).replace(/-/g, "") === t.replace(/-/g, "");
        const bait = tokens.some((x) => GLUE.includes(x) || GLUE.some((g) => x !== t && x.startsWith(g)));
        if (!whole && exactHits.length && !bait && !RISKY_ENDINGS.has(ending)) continue;

        return { name: o.name, official: o.domains[0] };
      }
    }
    return null;
  }

  return { registrable: reg, isPopular, isFreeHost, checkPage, linkBrand, orgsInText, size: orgs.length, popularSize: popular.size, built: index.built };
}
