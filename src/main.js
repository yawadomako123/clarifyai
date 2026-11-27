// App shell: navigation, theme, on-device AI status, install, routing.
import "./style.css";
import { isConfigured } from "./firebase.js";
import { $, $$, icon, applyTheme, setTheme, themePref, initSpotlight, moveIndicator } from "./ui/core.js";
import { app, flushQueue, queued } from "./state.js";
import * as AI from "./ai.js";
import * as N from "./notify.js";
import { renderClarify, useImage, setInput } from "./views/clarify.js";
import { renderTranslator, onShowTranslator, onNetworkChange } from "./views/translator.js";
import { renderDeadlines } from "./views/deadlines.js";
import { renderSettings, refreshSettings } from "./views/settings.js";
import { showOnboarding, hasOnboarded } from "./ui/onboarding.js";
import { loadTrust } from "./trust-loader.js";

applyTheme();

const ROUTES = {
  "/": { el: "page-clarify", label: "Clarify", icon: "scan" },
  "/translate": { el: "page-translate", label: "Translator", icon: "languages" },
  "/deadlines": { el: "page-deadlines", label: "Deadlines", icon: "calendar-clock" },
  "/settings": { el: "page-settings", label: "Settings", icon: "settings", hidden: true },
};

document.querySelector("#app").innerHTML = `
  <a class="skip-link" href="#main">Skip to content</a>
  <nav class="nav" aria-label="Main">
    <div class="nav-inner">
      <a class="logo" href="#/"><span class="logo-mark">${icon("scan")}</span>Clarity</a>
      <div class="nav-links" id="navLinks">
        <span class="nav-indicator"></span>
        ${Object.entries(ROUTES).filter(([, r]) => !r.hidden).map(([path, r]) => `<a href="#${path}" data-path="${path}">${icon(r.icon, "size-4")}<span>${r.label}</span>${path === "/deadlines" ? `<span class="badge-count" id="dlCount" hidden></span>` : ""}</a>`).join("")}
      </div>
      <div class="nav-right">
        <button id="installBtn" class="btn btn-outline btn-sm" type="button" hidden>${icon("download")}<span>Install</span></button>
        <button id="devicePill" class="status" type="button" aria-live="polite"><span class="dot"></span><span class="txt">Checking</span></button>
        <a href="#/settings" class="btn btn-ghost btn-icon btn-sm" id="settingsLink" aria-label="Settings" title="Settings">${icon("settings")}</a>
        <details class="menu" id="themeMenu">
          <summary class="btn btn-ghost btn-icon btn-sm" aria-label="Theme" title="Theme">${icon("sun", "theme-ic-light")}${icon("moon", "theme-ic-dark")}</summary>
          <div class="menu-pop" role="menu">
            <button type="button" role="menuitemradio" data-theme-pick="light">${icon("sun")}Light</button>
            <button type="button" role="menuitemradio" data-theme-pick="dark">${icon("moon")}Dark</button>
            <button type="button" role="menuitemradio" data-theme-pick="system">${icon("monitor")}System</button>
          </div>
        </details>
      </div>
    </div>
    <div id="offlineBar" class="offline-bar" role="status" hidden></div>
  </nav>
  <div class="shell">
    ${isConfigured ? "" : `<div class="alert alert-warning" style="margin-top:20px">${icon("warning")}<span>Firebase isn't configured yet. Copy <code>.env.example</code> to <code>.env</code> and add your project keys (see README).</span></div>`}
    <main id="main" tabindex="-1">
      <div id="page-clarify"></div>
      <div id="page-translate" hidden></div>
      <div id="page-deadlines" hidden></div>
      <div id="page-settings" hidden></div>
    </main>
    <footer class="foot">
      <span>${icon("shield-check", "size-4")}Firebase AI Logic hybrid inference with App Check</span>
      <span>${icon("cpu", "size-4")}Gemini Nano on-device. Gemini in the cloud for masked text only.</span>
    </footer>
  </div>`;

// Theme icon swap
const style = document.createElement("style");
style.textContent = `[data-theme="dark"] .theme-ic-light, [data-theme="light"] .theme-ic-dark { display: none; }`;
document.head.append(style);

renderClarify($("#page-clarify"));
renderTranslator($("#page-translate"));
renderDeadlines($("#page-deadlines"));
const enableDevice = () => $("#devicePill").click();
renderSettings($("#page-settings"), { enableDevice });
initSpotlight();
// The Trust Index (thousands of organisations + popular sites) loads quietly once the page is ready.
(self.requestIdleCallback || ((f) => setTimeout(f, 1200)))(() => loadTrust().then(() => refreshSettings({ enableDevice })));

// ---------- Router ----------
function route() {
  const path = (location.hash.replace(/^#/, "") || "/").split("?")[0];
  const current = ROUTES[path] ? path : "/";
  for (const [p, r] of Object.entries(ROUTES)) {
    const el = document.getElementById(r.el);
    const show = p === current;
    if (show && el.hidden) { el.classList.remove("panel-enter"); void el.offsetWidth; el.classList.add("panel-enter"); }
    el.hidden = !show;
  }
  $$("#navLinks a").forEach((a) => { if (a.dataset.path === current) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const activeLink = $(`#navLinks a[data-path="${current}"]`);
  $("#navLinks .nav-indicator").style.opacity = activeLink ? 1 : 0;
  requestAnimationFrame(() => activeLink && moveIndicator($("#navLinks"), activeLink));
  if (current === "/translate") requestAnimationFrame(onShowTranslator);
  if (current === "/settings") refreshSettings({ enableDevice });
  $("#settingsLink").classList.toggle("is-on", current === "/settings");
  if (current === "/settings") $("#settingsLink").setAttribute("aria-current", "page"); else $("#settingsLink").removeAttribute("aria-current");
  document.title = current === "/" ? "Clarity: understand anything, privately" : `${ROUTES[current].label} · Clarity`;
  window.scrollTo({ top: 0 });
}
addEventListener("hashchange", route);
addEventListener("resize", () => moveIndicator($("#navLinks"), $("#navLinks a[aria-current]")));
document.fonts?.ready.then(() => moveIndicator($("#navLinks"), $("#navLinks a[aria-current]")));
route();

// ---------- Theme menu ----------
const themeMenu = $("#themeMenu");
function markTheme() { $$("[data-theme-pick]", themeMenu).forEach((b) => b.setAttribute("aria-checked", String(b.dataset.themePick === themePref()))); }
$$("[data-theme-pick]", themeMenu).forEach((b) => (b.onclick = () => { setTheme(b.dataset.themePick); markTheme(); themeMenu.open = false; }));
document.addEventListener("click", (e) => { $$("details.menu[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  $$("details.menu[open]").forEach((d) => {
    d.open = false;
    if (d.contains(document.activeElement)) d.querySelector("summary")?.focus();
  });
});
markTheme();

// ---------- On-device AI status ----------
const pill = $("#devicePill");
async function refreshDevice() {
  app.device = await AI.deviceStatus();
  AI.setDeviceReady(app.device === "available");
  renderPill();
  refreshSettings({ enableDevice });
  renderOffline();
}
function renderPill(progress) {
  const map = {
    available: ["ok", "On-device AI"],
    downloadable: ["action", "Enable on-device AI"],
    downloading: ["action", progress != null ? `Downloading ${Math.round(progress * 100)}%` : "Downloading"],
    unavailable: ["cloud", "Cloud mode"],
    unsupported: ["cloud", "Cloud mode"],
    checking: ["", "Checking"],
  };
  const [cls, label] = map[app.device] || map.unavailable;
  pill.className = `status ${cls}`;
  pill.innerHTML = `<span class="dot"></span><span class="txt">${label}</span>`;
  pill.title = app.device === "available" ? "Gemini Nano is running on this device"
    : ["unavailable", "unsupported"].includes(app.device) ? "On-device AI isn't available in this browser. Clarity uses cloud Gemini on masked text."
    : label;
}
pill.addEventListener("click", async () => {
  if (!["downloadable", "downloading"].includes(app.device) || !isConfigured) return;
  app.device = "downloading";
  renderPill(0);
  try {
    await AI.prepareDevice((p) => renderPill(p));
    N.toast("Gemini Nano is ready. Clarity now runs on your device.", { type: "success" });
  } catch (e) {
    console.error(e);
    N.toast("Couldn't set up on-device AI. Clarity will keep using the cloud on masked text.", { type: "warn" });
  }
  refreshDevice();
});
refreshDevice().then(() => {
  // First visit: a short tour (not when opened from a share or a notification).
  if (!hasOnboarded() && !new URLSearchParams(location.search).size) {
    showOnboarding({ device: app.device === "downloadable" ? () => pill.click() : null });
  }
});

// ---------- Offline mode ----------
function renderOffline() {
  const bar = $("#offlineBar");
  document.body.classList.toggle("is-offline", !app.online);
  bar.hidden = app.online;
  if (app.online) return;
  const ai = app.device === "available"
    ? "AI runs on this device."
    : "The X-ray, Privacy Shield, Deadlines and offline language packs still work.";
  bar.innerHTML = `${icon("wifi-off", "size-4")}<span><strong>You're offline.</strong> ${ai}</span>`;
}
function setOnline(online) {
  if (app.online === online) return;
  app.online = online;
  renderOffline();
  onNetworkChange();
  if (online) {
    const n = queued();
    N.toast(n ? `Back online. Running ${n} saved request${n > 1 ? "s" : ""}.` : "Back online.", { type: "success", timeout: 3000 });
    flushQueue();
  } else {
    N.toast(app.device === "available" ? "You're offline. Clarity keeps running on your device." : "You're offline. Some features will wait until you reconnect.", { type: "warn", timeout: 5000 });
  }
}
addEventListener("online", () => setOnline(true));
addEventListener("offline", () => setOnline(false));
renderOffline();

// ---------- Deadline badge + reminders ----------
async function updateCount(all) {
  all ??= await N.listDeadlines();
  const n = all.filter((d) => !d.done && N.daysUntil(d.due) <= 7).length;
  const c = $("#dlCount");
  c.hidden = !n;
  c.textContent = n;
  moveIndicator($("#navLinks"), $("#navLinks a[aria-current]"));
}
N.onDeadlinesChange(updateCount);
updateCount();
N.checkReminders();
setInterval(() => N.checkReminders(), 30 * 60 * 1000);

// ---------- Paste a screenshot anywhere on Clarify ----------
document.addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
  if (!file || location.hash.startsWith("#/translate")) return;
  e.preventDefault();
  if (location.hash && location.hash !== "#/") location.hash = "#/";
  useImage(file);
});

// ---------- Installable app, share target, notification deep links ----------
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("Service worker failed", e));
}
let installPrompt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; $("#installBtn").hidden = false; });
$("#installBtn").onclick = async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  $("#installBtn").hidden = true;
  if (outcome === "accepted") N.toast("Clarity is installed. On your phone, share messages or screenshots straight to it.", { type: "success", timeout: 7000 });
};
addEventListener("appinstalled", () => ($("#installBtn").hidden = true));

(async function handleLaunch() {
  const params = new URLSearchParams(location.search);
  if (params.has("deadlines")) location.hash = "#/deadlines";
  if (params.has("shared")) {
    try {
      const shared = await self.clarityDB.get("share", "latest");
      await self.clarityDB.del("share", "latest");
      if (shared) {
        location.hash = "#/";
        setInput([shared.title, shared.text, shared.url].filter(Boolean).join("\n"));
        if (shared.image) await useImage(shared.image);
        N.toast("Shared to Clarity. Press Clarify to check it.", { type: "info" });
      }
    } catch (e) { console.warn(e); }
  }
  if (params.size) history.replaceState(null, "", "/" + location.hash);
})();
