// Live Shield engine: a hidden extension page. It holds the Trust Index in memory and runs
// Firebase AI Logic on Gemini Nano. Content scripts can't use the Prompt API, so they send
// work here (inside the extension, on this device). Offscreen pages can only use
// chrome.runtime, so the background passes settings and the person's own accounts along.
import "../src/firebase.js";
import { Shield } from "../src/shield.js";
import { xray, xrayNotes, analyzeLink, pageClaim, useTrust } from "../src/xray.js";
import { createTrust } from "../src/trust.js";
import * as AI from "../src/ai.js";

let indexP = null;
let trustKey = null;
async function ensureTrust(mine = []) {
  indexP ??= fetch(chrome.runtime.getURL("trust-index.json")).then((r) => r.json()).catch(() => null);
  const index = await indexP;
  const key = JSON.stringify(mine);
  if (index && key !== trustKey) { useTrust(createTrust(index, { mine })); trustKey = key; }
  return Boolean(index);
}

async function analyze({ text, allowCloud, mine }) {
  await ensureTrust(mine);
  const status = await AI.deviceStatus();
  AI.setDeviceReady(status === "available");
  const xr = xray(text);
  const links = xr.links.filter((l) => l.risk !== "low").map((l) => ({ raw: l.raw, risk: l.risk, real: l.real, why: l.findings[0]?.text }));
  if (status !== "available" && !allowCloud) return { mode: "xray-only", device: status, risk: xr.risk, links };
  const shield = new Shield();
  const masked = shield.maskPatterns(xr.cleaned);
  const { data, source } = await AI.understand(masked, xrayNotes(xr), { onDeviceOnly: !allowCloud });
  const d = shield.restore(data);
  return { mode: "ai", verdict: d.verdict, reason: d.verdictReason, kind: d.kind, source, risk: xr.risk, links };
}

async function checkPage({ texts, host, url, mine }) {
  const indexed = await ensureTrust(mine);
  const claim = pageClaim(texts || [], host);
  const addr = analyzeLink(url || `https://${host}/`);
  if (claim) return { ...claim, indexed };
  if (addr.risk === "high") return { level: "block", real: addr.real, why: addr.findings[0]?.text, indexed };
  return { level: "ok", indexed };
}

async function checkLinks({ urls, mine }) {
  await ensureTrust(mine);
  const out = {};
  for (const u of urls || []) {
    const r = analyzeLink(u);
    if (r.risk !== "low") out[u] = { risk: r.risk, real: r.real, why: r.findings[0]?.text };
  }
  return out;
}

const HANDLERS = { analyze, checkPage, checkLinks };
chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg?.target !== "offscreen" || !HANDLERS[msg.type]) return;
  HANDLERS[msg.type](msg)
    .then(send)
    .catch((e) => send({ error: String(e?.message || e), mode: "xray-only", level: "ok" }));
  return true;
});
