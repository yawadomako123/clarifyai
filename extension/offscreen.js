// Live Shield engine: a hidden extension page where Firebase AI Logic runs Gemini Nano.
// Content scripts can't use the Prompt API, so they send text here (inside the extension,
// on this device). By default the verdict is on-device only: nothing goes to the cloud
// unless the person turned on "Use the cloud when on-device AI isn't available".
import "../src/firebase.js";
import { Shield } from "../src/shield.js";
import { xray, xrayNotes } from "../src/xray.js";
import * as AI from "../src/ai.js";

async function analyze(text) {
  const { liveShieldCloud } = await chrome.storage.local.get({ liveShieldCloud: false });
  const status = await AI.deviceStatus();
  AI.setDeviceReady(status === "available");
  if (status !== "available" && !liveShieldCloud) return { mode: "xray-only", device: status };

  const xr = xray(text);
  const shield = new Shield();
  const masked = shield.maskPatterns(xr.cleaned);
  const { data, source } = await AI.understand(masked, xrayNotes(xr), { onDeviceOnly: !liveShieldCloud });
  const d = shield.restore(data);
  return { mode: "ai", verdict: d.verdict, reason: d.verdictReason, kind: d.kind, source };
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (msg?.target !== "offscreen" || msg.type !== "analyze") return;
  analyze(String(msg.text || ""))
    .then(send)
    .catch((e) => send({ mode: "xray-only", error: String(e?.message || e) }));
  return true; // async response
});
