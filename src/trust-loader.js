// Loads the Trust Index once (in the background, after the page is ready) and applies the
// person's own "My banks and accounts". Stored only on this device.
import { useTrust } from "./xray.js";
import { createTrust } from "./trust.js";

const KEY = "clarity-my-accounts";
let index = null;
let loading = null;

export function myAccounts() {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
export function saveMyAccounts(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode: kept for this visit only */ }
  refreshTrust(list);
}
export function refreshTrust(mine = myAccounts()) {
  if (index) useTrust(createTrust(index, { mine }));
}
/** Resolves when the index is ready (or failed to load; the built-in rules still apply). */
export function loadTrust(url = "/trust-index.json") {
  loading ??= fetch(url)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { index = j; refreshTrust(); return j; })
    .catch(() => null);
  return loading;
}
export const trustInfo = () => (index ? { orgs: index.orgs.length, popular: index.popular.length, built: index.built } : null);

/** "https://www.MyBank.com/login" -> "mybank.com" (the part people recognise). */
export function cleanDomain(input) {
  const s = String(input || "").trim().toLowerCase();
  try { return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, ""); } catch { return ""; }
}
