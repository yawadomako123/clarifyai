import { test } from "node:test";
import assert from "node:assert/strict";
import { findLinks, analyzeLink, findInvisible, xray, registrable, toUnicodeHost } from "../src/xray.js";

const risk = (u) => analyzeLink(u).risk;
const says = (u, re) => analyzeLink(u).findings.some((f) => re.test(f.text));

test("finds links with and without scheme, ignores prices and emails", () => {
  const links = findLinks("Pay $1.99 at https://usps-redeliver-help.com/track?id=1, or paypal-help.top/login. Mail a@b.com. Visit www.gov.uk.");
  assert.deepEqual(links, ["https://usps-redeliver-help.com/track?id=1", "paypal-help.top/login", "www.gov.uk"]);
});

test("registrable domain handles multi-part suffixes", () => {
  assert.equal(registrable("secure.login.barclays.co.uk"), "barclays.co.uk");
  assert.equal(registrable("a.b.example.com"), "example.com");
});

test("official sites are low risk", () => {
  for (const u of ["https://www.usps.com/track", "https://www.paypal.com/signin", "https://tools.usps.com", "https://www.gov.uk/vehicle-tax", "https://amazon.co.uk/orders"]) {
    assert.equal(risk(u), "low", u);
  }
});

test("brand impersonation is high risk and names the real site", () => {
  assert.equal(risk("https://usps-redeliver-help.com/track"), "high");
  assert.ok(says("https://usps-redeliver-help.com/track", /usps-redeliver-help\.com/));
  assert.equal(risk("http://paypal.com.account-verify.xyz/login"), "high");
  assert.equal(risk("https://arnazon.com/deal"), "high"); // rn → m
  assert.equal(risk("https://paypa1.com"), "high"); // 1 → l
});

test("decoy @ trick reveals the real destination", () => {
  assert.equal(risk("https://www.paypal.com@evil-site.ru/login"), "high");
  assert.ok(says("https://www.paypal.com@evil-site.ru/login", /evil-site\.ru/));
});

test("look-alike letters and punycode are caught", () => {
  assert.equal(risk("https://pаypal.com/login"), "high"); // Cyrillic а
  assert.equal(toUnicodeHost("xn--pypal-4ve.com"), "pаypal.com");
  assert.ok(says("https://xn--pypal-4ve.com", /look like "paypal\.com"/));
});

test("shorteners, IP hosts, risky endings and redirects are flagged", () => {
  assert.equal(risk("https://bit.ly/3abcd"), "medium");
  assert.equal(risk("http://192.168.4.20/bank"), "high");
  assert.equal(risk("https://cheap-deals.top"), "medium");
  assert.ok(says("https://example.com/r?url=https%3A%2F%2Fphish.example.net%2Fx", /phish|example\.net/));
});

test("does not flag words that merely contain a short brand", () => {
  assert.equal(risk("https://startups.com/groups"), "low"); // contains "ups"
});

test("invisible characters and mixed alphabets are detected and cleaned", () => {
  const t = "Your acc​ount is locked. Log in to Аpple now‮";
  const r = findInvisible(t);
  assert.equal(r.findings.length, 3);
  assert.equal(r.cleaned, "Your account is locked. Log in to Аpple now");
});

test("full xray of a clean message is low risk", () => {
  const r = xray("Hi Mum, dinner at 7? See https://www.bbc.co.uk/weather");
  assert.equal(r.risk, "low");
  assert.equal(r.links.length, 1);
});
