// Trust engine tests on a small hand-made index (independent of the downloaded data).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createTrust, normName, makeRegistrable } from "../src/trust.js";

const INDEX = {
  psl: ["com", "net", "org", "top", "gh", "com.gh", "co.uk", "uk", "app", "web.app", "github.io", "io", "example", "co.za", "za"],
  popular: ["google.com", "bbc.co.uk", "github.io", "ubuntu.com", "web.app"],
  orgs: [
    [["GCB Bank", "Ghana Commercial Bank"], ["gcbbank.com.gh"], "bank", "GH", 6],
    [["Fidelity Bank Ghana"], ["fidelitybank.com.gh"], "bank", "GH", 4],
    [["Ubuntu Bank"], ["ubuntu.co.za"], "bank", "ZA", 2],
    [["Standard Bank"], ["standardbank.co.za"], "bank", "ZA", 30],
  ],
};
const T = createTrust(INDEX, { mine: [{ name: "Riverside Credit Union", domain: "riversidecu.org" }] });

test("reads addresses with the Public Suffix List", () => {
  const r = makeRegistrable(INDEX.psl);
  assert.equal(r("ibank.gcbbank.com.gh"), "gcbbank.com.gh");
  assert.equal(r("evil.github.io"), "evil.github.io"); // each github.io site is its own owner
  assert.equal(r("clarity-ai-9b04c.web.app"), "clarity-ai-9b04c.web.app");
  assert.equal(r("news.bbc.co.uk"), "bbc.co.uk");
});

test("normalises names", () => {
  assert.equal(normName("GCB Bank PLC."), "gcb bank");
  assert.equal(normName("Société Générale"), "societe generale");
});

test("a page naming a bank on the wrong address is blocked; the real site is fine", () => {
  assert.equal(T.checkPage(["GCB Bank | Internet Banking"], "gcb-ibank-login.top").level, "block");
  assert.equal(T.checkPage(["Ghana Commercial Bank: Sign in"], "secure-portal.example").brand, "GCB Bank");
  assert.equal(T.checkPage(["GCB Bank | Internet Banking"], "ibank.gcbbank.com.gh").level, "ok");
  assert.equal(T.checkPage(["Fidelity Bank Ghana Online"], "fidelitybank.com.gh").level, "ok");
});

test("free website builders asking for a bank password are blocked, popular or not", () => {
  const r = T.checkPage(["Standard Bank Online Banking"], "standard-bank-secure.github.io");
  assert.equal(r.level, "block");
  assert.equal(r.reason, "free-host");
});

test("related or well-known addresses get a softer warning, not a block", () => {
  assert.equal(T.checkPage(["GCB Bank"], "gcbbank.com").level, "warn"); // same name, other ending
  assert.equal(T.checkPage(["Standard Bank results"], "news.bbc.co.uk").level, "warn");
});

test("my own accounts are always protected, even small ones no list knows", () => {
  const r = T.checkPage(["Riverside Credit Union member login"], "riverside-cu-verify.top");
  assert.equal(r.level, "block");
  assert.equal(r.reason, "mine");
  assert.equal(T.checkPage(["Riverside Credit Union member login"], "online.riversidecu.org").level, "ok");
  assert.equal(T.linkBrand("riversidecu-login.top")?.name, "Riverside Credit Union");
});

test("links that pretend to be a known organisation", () => {
  assert.equal(T.linkBrand("gcbbank-secure.top")?.name, "GCB Bank");
  assert.equal(T.linkBrand("gcbbanklogin.top")?.name, "GCB Bank");
  assert.equal(T.linkBrand("verify.fidelitybank-alerts.net")?.name, "Fidelity Bank Ghana");
  assert.equal(T.linkBrand("ibank.gcbbank.com.gh"), null);
});

test("no false alarms: unrelated sites, popular sites and ambiguous names", () => {
  assert.equal(T.linkBrand("mykitchen-recipes.com"), null);
  assert.equal(T.linkBrand("ubuntu-mirror.university.org"), null); // 'ubuntu' is also ubuntu.com
  assert.equal(T.checkPage(["Sign in | Kofi's Coffee"], "kofiscoffee.com").level, "ok");
  assert.equal(T.checkPage(["First National Community Bank"], "fncb.example").level, "ok"); // all-generic words
});
