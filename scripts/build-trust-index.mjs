// Builds the Clarity Trust Index from public sources:
//  - Wikidata (CC0): banks, payment and mobile-money services, delivery and postal
//    services, telecoms, insurers, crypto exchanges, marketplaces, social networks,
//    email providers, airlines and utilities, each with its official website.
//  - Public Suffix List (MPL 2.0, Mozilla): how to read web addresses correctly.
//  - Tranco (research ranking of popular sites): the most-visited real websites.
// Output: public/trust-index.json (web app) and extension/public/trust-index.json.
//
// Usage: node scripts/build-trust-index.mjs [--top 100000]
import { writeFileSync, mkdirSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOP = Number(process.argv[process.argv.indexOf("--top") + 1]) || 100000;
const UA = "ClarityTrustIndex/1.0 (open-source scam-protection research; https://github.com/yawadomako123/clarifyai)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Wikidata classes (verified by label) -> our kind.
const TYPES = {
  Q22687: "bank", Q848507: "bank", Q3277997: "bank", Q157963: "bank", Q449067: "bank", Q76218249: "bank", Q60767305: "bank",
  Q745877: "bank", Q66344: "bank", Q650241: "finance", Q319845: "finance", Q2073644: "finance", Q2143354: "insurance",
  Q25401607: "crypto", Q1956140: "payments", Q1365703: "payments", Q986008: "payments", Q1529128: "post", Q848466: "post",
  Q1468664: "delivery", Q2401749: "telecom", Q1941618: "telecom", Q3390477: "shopping", Q212930: "shopping", Q19967801: "online",
  Q3220391: "social", Q327618: "email", Q46970: "airline", Q1951366: "utility",
};

// Hosts that serve many different organisations' pages: an entry pointing here isn't an official site.
const PLATFORMS = new Set(["facebook.com", "twitter.com", "x.com", "instagram.com", "linkedin.com", "youtube.com", "wikipedia.org", "wikimedia.org",
  "google.com", "blogspot.com", "wordpress.com", "github.com", "medium.com", "apple.com", "play.google.com", "archive.org", "web.archive.org",
  "tiktok.com", "t.me", "telegram.org", "wixsite.com", "weebly.com", "yahoo.com", "angel.co", "crunchbase.com", "bloomberg.com"]);

async function sparql(query, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    const r = await fetch("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
      body: "query=" + encodeURIComponent(query),
    });
    if (r.ok) return (await r.json()).results.bindings;
    console.warn(`  Wikidata HTTP ${r.status}, retry ${i}/${tries}`);
    await sleep(5000 * i);
  }
  throw new Error("Wikidata query failed");
}

// ---------- Public Suffix List ----------
async function publicSuffixes() {
  const txt = await (await fetch("https://publicsuffix.org/list/public_suffix_list.dat", { headers: { "User-Agent": UA } })).text();
  const rules = [];
  for (const line of txt.split("\n")) {
    const l = line.trim();
    if (!l || l.startsWith("//")) continue;
    rules.push(l.split(/\s/)[0].toLowerCase());
  }
  return rules;
}
function makeRegistrable(rules) {
  const exact = new Set(rules.filter((r) => !r.startsWith("*.") && !r.startsWith("!")));
  const wild = new Set(rules.filter((r) => r.startsWith("*.")).map((r) => r.slice(2)));
  const except = new Set(rules.filter((r) => r.startsWith("!")).map((r) => r.slice(1)));
  return (host) => {
    const parts = String(host).toLowerCase().replace(/\.$/, "").split(".");
    for (let i = 0; i < parts.length; i++) {
      const cand = parts.slice(i).join(".");
      if (except.has(cand)) return cand;
      const rest = parts.slice(i + 1).join(".");
      if (exact.has(cand) || (rest && wild.has(rest))) return i === 0 ? null : parts.slice(i - 1).join(".");
    }
    return parts.slice(-2).join(".");
  };
}

// ---------- Tranco top sites (zip with one CSV) ----------
async function tranco() {
  const buf = Buffer.from(await (await fetch("https://tranco-list.eu/top-1m.csv.zip", { headers: { "User-Agent": UA } })).arrayBuffer());
  // Local file header: signature 0x04034b50, then the compressed data.
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error("unexpected Tranco download");
  const method = buf.readUInt16LE(8);
  const size = buf.readUInt32LE(18);
  const nameLen = buf.readUInt16LE(26);
  const extraLen = buf.readUInt16LE(28);
  const start = 30 + nameLen + extraLen;
  let data = buf.subarray(start, size ? start + size : undefined);
  if (method === 8) data = inflateRawSync(data);
  const out = [];
  for (const line of data.toString("utf8").split("\n")) {
    const d = line.split(",")[1]?.trim();
    if (d) out.push(d.toLowerCase());
    if (out.length >= TOP) break;
  }
  return out;
}

// ---------- Wikidata organisations ----------
async function organisations(registrable) {
  const orgs = new Map(); // qid -> { names:Set, domains:Set, kind, cc, links }
  for (const [qid, kind] of Object.entries(TYPES)) {
    // Names in 12 languages plus the organisation's own native name, so banks named only in their own language are kept.
    const rows = await sparql(`SELECT ?org ?site ?cc ?links (GROUP_CONCAT(DISTINCT ?name; separator="|") AS ?names) WHERE {
        ?org wdt:P31 wd:${qid} ; wdt:P856 ?site ; wikibase:sitelinks ?links .
        { ?org rdfs:label ?name FILTER(LANG(?name) IN ("en","fr","de","es","pt","it","nl","pl","tr","id","sw","ar")) }
        UNION { ?org skos:altLabel ?name FILTER(LANG(?name) IN ("en","fr","de","es","pt")) }
        UNION { ?org wdt:P1448 ?name }
        OPTIONAL { ?org wdt:P17/wdt:P297 ?cc }
        FILTER NOT EXISTS { ?org wdt:P576 [] }
      } GROUP BY ?org ?site ?cc ?links`);
    let added = 0;
    for (const r of rows) {
      let host;
      try { host = new URL(r.site.value).hostname.toLowerCase().replace(/^www\./, ""); } catch { continue; }
      const reg = registrable(host);
      if (!reg || PLATFORMS.has(reg) || PLATFORMS.has(host)) continue;
      const id = r.org.value.split("/").pop();
      const o = orgs.get(id) || { names: new Set(), domains: new Set(), kind, cc: r.cc?.value || "", links: Number(r.links.value) };
      for (const n of (r.names?.value || "").split("|")) if (n && n.length <= 60) o.names.add(n);
      if (!o.names.size) continue;
      o.domains.add(reg);
      if (!orgs.has(id)) { orgs.set(id, o); added++; }
    }
    console.log(`  ${kind.padEnd(10)} ${qid.padEnd(10)} ${rows.length} rows, ${added} new organisations`);
    await sleep(1500); // be polite to the free Wikidata service
  }
  return orgs;
}

// ---------- Build ----------
console.log("Public Suffix List...");
const psl = await publicSuffixes();
const registrable = makeRegistrable(psl);
console.log(`  ${psl.length} rules`);

console.log("Wikidata organisations...");
const orgs = await organisations(registrable);

// Domains used by many unrelated organisations are shared hosts, not official sites.
const domainCount = new Map();
for (const o of orgs.values()) for (const d of o.domains) domainCount.set(d, (domainCount.get(d) || 0) + 1);
const shared = new Set([...domainCount].filter(([, n]) => n > 15).map(([d]) => d));

console.log(`Tranco top ${TOP}...`);
const popular = [...new Set((await tranco()).map((d) => registrable(d)).filter(Boolean))];
console.log(`  ${popular.length} popular registrable domains`);

const list = [];
for (const o of orgs.values()) {
  const domains = [...o.domains].filter((d) => !shared.has(d));
  if (!domains.length) continue;
  // Show a Latin-script name first (used in warnings); keep the rest for matching.
  const names = [...o.names].sort((x, y) => (/^[ -~]+$/.test(y) ? 1 : 0) - (/^[ -~]+$/.test(x) ? 1 : 0) || Math.abs(x.length - 18) - Math.abs(y.length - 18));
  list.push([names, domains, o.kind, o.cc, o.links]);
}
list.sort((a, b) => b[4] - a[4]);

const index = {
  v: 1,
  built: new Date().toISOString().slice(0, 10),
  sources: {
    wikidata: "Wikidata (CC0 1.0), https://www.wikidata.org",
    psl: "Public Suffix List (MPL 2.0), https://publicsuffix.org",
    tranco: `Tranco top ${TOP} (Le Pochat et al., NDSS 2019), https://tranco-list.eu`,
  },
  psl,
  popular,
  orgs: list, // [names[], domains[], kind, countryCode, wikipediaSitelinks]
};
const json = JSON.stringify(index);
for (const out of ["public/trust-index.json", "extension/public/trust-index.json"]) {
  mkdirSync(resolve(ROOT, dirname(out)), { recursive: true });
  writeFileSync(resolve(ROOT, out), json);
}
const kinds = list.reduce((m, o) => ((m[o[2]] = (m[o[2]] || 0) + 1), m), {});
console.log(`Done: ${list.length} organisations, ${popular.length} popular domains, ${(json.length / 1048576).toFixed(2)} MB`);
console.log("By kind:", JSON.stringify(kinds));
