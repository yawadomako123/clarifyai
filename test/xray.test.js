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

// ---------- False alarms on genuine messages (regression) ----------
import { xrayNotes } from "../src/xray.js";

const GENUINE = {
  "news link about a brand": "Did you see this? https://www.bbc.co.uk/news/business/apple-results-q4",
  "restaurant whose name starts with a brand": "Dinner Friday? Menu: https://www.applebees.com/en/menu",
  "resort whose name starts with a brand": "Booking confirmed: https://www.steamboat.com/plan-your-trip",
  "other brand-prefixed names": "https://citizen.com https://metallica.com https://apply.com https://googly.com",
  "real shop on a .shop domain": "Your beans ship tomorrow. Questions? https://kofiscoffee.shop/help",
  "real tracking link": "Track at https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223197428490",
  "soft hyphen from a copied email": "Dear parents,­ the school trip is on Monday.",
  "family emoji and WhatsApp direction marks": "‎Mum: Coming Sunday? \u{1F468}‍\u{1F469}‍\u{1F467}‎",
  "right-to-left language text": "‏مرحبا‏ see you at 5",
  "Russian text without Latin letters": "Привет, как дела?",
};
for (const [name, text] of Object.entries(GENUINE)) {
  test(`no false alarm: ${name}`, () => {
    const r = xray(text);
    assert.equal(r.risk, "low", JSON.stringify([...r.invisible, ...r.links.flatMap((l) => l.findings)]));
  });
}

test("still catches brands glued to bait words and brand names in phishing paths", () => {
  assert.equal(risk("https://paypalsecure.com/x"), "high");
  assert.equal(risk("https://appleid-verify.net"), "high");
  assert.equal(risk("https://evil.example/paypal/login"), "medium");
  assert.equal(risk("https://paypl.com"), "high");
});

test("zero-width characters hidden inside a word are still caught", () => {
  assert.equal(findInvisible("Log in to pay​pal now").findings.length, 1);
});

test("X-ray notes give the AI reassurance as well as warnings", () => {
  const ok = xrayNotes(xray("Track it at https://www.amazon.com/orders"));
  assert.ok(ok.some((n) => /no signs of a fake site: amazon\.com/.test(n)));
  assert.ok(ok.some((n) => /No hidden characters/.test(n)));
  const bad = xrayNotes(xray("Pay at https://usps-redeliver-help.com/track"));
  assert.ok(bad.some((n) => /Pretends to be USPS/.test(n)));
  assert.ok(xrayNotes(xray("See you at 5")).includes("The message contains no links."));
});

// ---------- Live Shield: page claims ----------
import { pageClaim } from "../src/xray.js";

test("a page calling itself a brand on someone else's domain is caught", () => {
  assert.equal(pageClaim(["PayPal: Log in to your account"], "paypal-secure-login.com")?.official, "paypal.com");
  assert.equal(pageClaim(["Sign in", "Netflix"], "netflix-billing-help.top")?.official, "netflix.com");
  assert.equal(pageClaim(["Sign in to Meridian Trust Bank"], "clarity-ai-9b04c.web.app")?.brand, "Meridian Trust Bank");
});

test("the real brand's own site is not flagged", () => {
  assert.equal(pageClaim(["Log in to your PayPal account"], "www.paypal.com"), null);
  assert.equal(pageClaim(["Bank of America | Online Banking"], "secure.bankofamerica.com"), null);
  assert.equal(pageClaim(["Sign in - Google Accounts", "Google Account"], "accounts.google.com"), null);
  assert.equal(pageClaim(["Meridian Trust Bank"], "online.meridiantrust.example"), null);
});

test("pages that don't name a brand, or only mention it in passing words, are fine", () => {
  assert.equal(pageClaim(["Sign in | Kofi's Coffee"], "kofiscoffee.shop"), null);
  assert.equal(pageClaim(["Upstream payments login"], "upstream.example"), null); // 'ups' inside a word
  assert.equal(pageClaim(["Chasefield community login"], "chasefield.example"), null);
});
