// Accuracy check for the Trust Index on real data.
//  1. Every organisation's own official site must pass the sign-in page check.
//  2. Fake addresses built from real organisations' names must be caught.
//  3. False alarms: ordinary real websites (Tranco ranks 100,001-150,000, not in the
//     popular list) must not be flagged as pretending to be someone.
// Usage: node scripts/eval-trust.mjs
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { createTrust } from "../src/trust.js";

const index = JSON.parse(readFileSync(new URL("../public/trust-index.json", import.meta.url), "utf8"));
const T = createTrust(index);
console.log(`Index: ${index.orgs.length} organisations, ${index.popular.length} popular domains (built ${index.built})\n`);

// 1. Official sites pass
let okCount = 0, notOk = [];
for (const [names, domains] of index.orgs) {
  const r = T.checkPage([names[0], "Sign in"], `www.${domains[0]}`);
  if (r.level === "ok") okCount++; else notOk.push(`${names[0]} @ ${domains[0]} -> ${r.level} (${r.brand}, ${r.official})`);
}
console.log(`1. Official sites pass:      ${okCount}/${index.orgs.length} (${(100 * okCount / index.orgs.length).toFixed(2)}%)`);
for (const x of notOk.slice(0, 8)) console.log("     " + x);

// 2. Fakes built from real banks' names
const banks = index.orgs.filter((o) => o[2] === "bank" && o[4] >= 3);
const label = (d) => d.split(".")[0];
let caughtPage = 0, caughtLink = 0, tried = 0;
const misses = [];
for (const [names, domains] of banks) {
  const l = label(domains[0]);
  if (l.length < 5) continue;
  tried++;
  const page = T.checkPage([names[0], "Online Banking", "Sign in"], `${l}-secure-login.top`);
  if (page.level === "block") caughtPage++; else misses.push(`page: ${names[0]} on ${l}-secure-login.top -> ${page.level}`);
  if (T.linkBrand(`${l}-verify.top`)) caughtLink++; else misses.push(`link: ${l}-verify.top`);
}
console.log(`2. Fake sign-in pages caught: ${caughtPage}/${tried} (${(100 * caughtPage / tried).toFixed(1)}%)`);
console.log(`   Fake links caught:         ${caughtLink}/${tried} (${(100 * caughtLink / tried).toFixed(1)}%)`);
for (const x of misses.slice(0, 6)) console.log("     miss " + x);

// 3. False alarms on ordinary websites
const buf = Buffer.from(await (await fetch("https://tranco-list.eu/top-1m.csv.zip", { headers: { "User-Agent": "ClarityTrustEval/1.0" } })).arrayBuffer());
const start = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28);
const size = buf.readUInt32LE(18);
const csv = inflateRawSync(buf.subarray(start, size ? start + size : undefined)).toString("utf8").split("\n");
const ordinary = csv.slice(100000, 150000).map((l) => l.split(",")[1]?.trim()).filter(Boolean);
const flagged = ordinary.filter((d) => T.linkBrand(d));
console.log(`3. False alarms (links):     ${flagged.length}/${ordinary.length} ordinary websites (${(100 * flagged.length / ordinary.length).toFixed(2)}%)`);
for (const d of flagged.slice(0, 15)) console.log(`     ${d} -> ${T.linkBrand(d).name} (${T.linkBrand(d).official})`);
