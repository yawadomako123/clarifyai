// Settings: appearance, language, on-device AI, notifications, offline data, privacy.
import { $, $$, esc, icon, store, setTheme, themePref, wireArrowNav } from "../ui/core.js";
import { showOnboarding } from "../ui/onboarding.js";
import { app, LANGS, guessLang } from "../state.js";
import * as N from "../notify.js";
import * as Off from "../offline.js";
import { myAccounts, saveMyAccounts, trustInfo, cleanDomain } from "../trust-loader.js";

const LOCAL_KEYS = ["clarity-my-accounts", "clarity-theme", "clarity-reader-lang", "clarity-tr-target", "clarity-tr-source", "clarity-recent-translations", "clarity-onboarded"];

export function renderSettings(root, { enableDevice }) {
  root.innerHTML = `
  <header class="page-head">
    <span class="eyebrow reveal"><span class="pill">${icon("lock")}Private</span>Everything here is saved only on this device</span>
    <h1 class="reveal" style="--i:1;margin-top:16px">Settings</h1>
  </header>
  <div class="settings-grid">
    <section class="card card-pad reveal" style="--i:2">
      <div class="card-head"><span class="icon-tile">${icon("sun")}</span><h2>Appearance</h2></div>
      <div class="setting"><div><div class="s-t">Theme</div><div class="s-d">System follows your device setting.</div></div>
        <div class="tabs" id="setTheme" role="radiogroup" aria-label="Theme">
          ${[["light", "sun", "Light"], ["dark", "moon", "Dark"], ["system", "monitor", "System"]].map(([v, ic, l]) => `<button type="button" role="radio" data-theme-set="${v}" aria-checked="${themePref() === v}" aria-selected="${themePref() === v}">${icon(ic)}${l}</button>`).join("")}
        </div></div>
    </section>

    <section class="card card-pad reveal" style="--i:3">
      <div class="card-head"><span class="icon-tile">${icon("languages")}</span><h2>Language</h2></div>
      <div class="setting"><div><div class="s-t">Explain messages in</div><div class="s-d">Verdicts and explanations come back in this language.</div></div>
        <select class="select" id="setReader" aria-label="Explain messages in" style="max-width:200px">${Object.keys(LANGS).map((l) => `<option ${l === (store.get("clarity-reader-lang") || guessLang()) ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div class="setting"><div><div class="s-t">Translate into</div><div class="s-d">Default language on the Translator.</div></div>
        <select class="select" id="setTarget" aria-label="Translate into" style="max-width:200px">${Object.keys(LANGS).map((l) => `<option ${l === (store.get("clarity-tr-target") || "Spanish") ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    </section>

    <section class="card card-pad reveal" style="--i:4">
      <div class="card-head"><span class="icon-tile">${icon("cpu")}</span><h2>On-device AI</h2></div>
      <div id="setDevice"></div>
    </section>

    <section class="card card-pad reveal" style="--i:5">
      <div class="card-head"><span class="icon-tile">${icon("bell")}</span><h2>Reminders</h2></div>
      <div id="setNotif"></div>
    </section>

    <section class="card card-pad reveal" style="--i:6">
      <div class="card-head"><span class="icon-tile">${icon("download")}</span><h2>Offline language packs</h2></div>
      <div id="setPacks"></div>
    </section>

    <section class="card card-pad reveal" style="--i:7">
      <div class="card-head"><span class="icon-tile">${icon("fingerprint")}</span><div><h2>My banks and accounts</h2><p class="muted" style="font-size:12.5px">Add the real websites of services you use. Any page or link that uses their name somewhere else is flagged.</p></div></div>
      <div id="setMine"></div>
      <form id="setMineForm" class="row" style="margin-top:10px" autocomplete="off">
        <input class="input" id="mineName" placeholder="Name, e.g. GCB Bank" maxlength="60" aria-label="Bank or service name" required />
        <input class="input" id="mineSite" placeholder="Real website, e.g. gcbbank.com.gh" maxlength="120" aria-label="Real website" required />
        <button class="btn btn-primary btn-sm" type="submit">${icon("check")}Add</button>
      </form>
      <p class="muted" id="trustInfo" style="font-size:12px;margin-top:10px"></p>
    </section>

    <section class="card card-pad reveal" style="--i:8">
      <div class="card-head"><span class="icon-tile">${icon("shield-check")}</span><h2>Privacy and data</h2></div>
      <ul class="clean" style="font-size:14px">
        <li>${icon("lock")}<span>Names, numbers and addresses are masked on this device before any AI sees a message.</span></li>
        <li>${icon("cpu")}<span>With on-device AI, messages never leave this device at all.</span></li>
        <li>${icon("fingerprint")}<span>Clarity has no accounts and no analytics. Nothing you paste is stored on a server.</span></li>
      </ul>
      <div class="row" style="margin-top:16px">
        <button class="btn btn-outline btn-sm" type="button" id="setTour">${icon("sparkles")}Show the tour again</button>
        <button class="btn btn-danger-soft btn-sm" type="button" id="setClear">${icon("trash")}Clear all data on this device</button>
      </div>
    </section>
  </div>
  <p class="muted" style="font-size:12.5px;margin-top:18px;text-align:center">Clarity is open source: <a href="https://github.com/yawadomako123/clarifyai" target="_blank" rel="noopener">github.com/yawadomako123/clarifyai</a></p>`;

  $$("[data-theme-set]", root).forEach((b) => (b.onclick = () => {
    setTheme(b.dataset.themeSet);
    $$("[data-theme-set]", root).forEach((x) => { const on = x === b; x.setAttribute("aria-checked", String(on)); x.setAttribute("aria-selected", String(on)); });
  }));
  wireArrowNav($("#setTheme", root), "[data-theme-set]");
  $("#setReader").onchange = (e) => { store.set("clarity-reader-lang", e.target.value); N.toast(`Explanations will come back in ${e.target.value}.`, { type: "success" }); };
  $("#setTarget").onchange = (e) => {
    store.set("clarity-tr-target", e.target.value);
    const t = $("#trTarget");
    if (t) { t.value = e.target.value; t.dispatchEvent(new Event("change")); }
    N.toast(`The Translator will default to ${e.target.value}.`, { type: "success" });
  };
  $("#setTour").onclick = () => showOnboarding({ device: app.device === "downloadable" ? enableDevice : null });
  $("#setClear").onclick = () => confirmClear();
  $("#setMineForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("#mineName").value.trim();
    const domain = cleanDomain($("#mineSite").value);
    if (!name || !domain || !domain.includes(".")) { N.toast("Enter a name and a real website address, like gcbbank.com.gh.", { type: "warn" }); return; }
    saveMyAccounts([...myAccounts().filter((m) => m.domain !== domain), { name, domain }]);
    $("#mineName").value = ""; $("#mineSite").value = "";
    N.toast(`Protecting ${name}: only ${domain} can use its name for sign-in.`, { type: "success" });
    drawMine();
  };
  drawMine();
  refreshSettings({ enableDevice });
}

/** Re-draw the parts that change (device status, notifications, packs). */
export async function refreshSettings({ enableDevice } = {}) {
  const dev = $("#setDevice");
  if (!dev) return;
  const map = {
    available: ["badge-success", "Ready", "Gemini Nano is running on this computer. Messages are analysed without leaving it."],
    downloadable: ["badge-warning", "Not downloaded", "Your browser supports Gemini Nano. Download it once (a few GB) to run Clarity on this device."],
    downloading: ["badge-warning", "Downloading", "Gemini Nano is downloading in the background."],
    unavailable: ["badge-muted", "Not available", "This device can't run Gemini Nano. Clarity uses cloud Gemini on masked text instead."],
    unsupported: ["badge-muted", "Not supported here", "On-device AI needs a recent desktop Chrome. On phones, Clarity uses cloud Gemini on masked text."],
    checking: ["badge-muted", "Checking", ""],
  };
  const [cls, label, desc] = map[app.device] || map.unavailable;
  dev.innerHTML = `<div class="setting" style="padding-top:0"><div><div class="s-t">Gemini Nano <span class="badge ${cls}" style="margin-left:6px">${label}</span></div><div class="s-d">${esc(desc)}</div></div>
    ${app.device === "downloadable" && enableDevice ? `<button class="btn btn-primary btn-sm" type="button" id="setEnable">${icon("download")}Download</button>` : ""}</div>
    ${["unsupported", "downloadable"].includes(app.device) ? `<details class="disclosure"><summary>How to turn it on ${icon("chevron-down")}</summary>
      <ol style="font-size:13.5px;margin:10px 0 0;padding-left:20px;display:grid;gap:4px">
        <li>Update to the latest desktop Chrome (Windows, Mac, Linux or ChromeOS). Recent versions include on-device AI for websites.</li>
        <li>Make sure you have about 22 GB of free disk space, and a graphics card with more than 4 GB of memory or 16 GB of RAM.</li>
        <li>If it still says unsupported, open <code>chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</code>, choose Enabled, and relaunch.</li>
        <li>Come back here and press Download.</li>
      </ol></details>` : ""}`;
  $("#setEnable")?.addEventListener("click", () => enableDevice());

  const ti = trustInfo();
  const tEl = $("#trustInfo");
  if (tEl) tEl.textContent = ti
    ? `Clarity also checks against ${ti.orgs.toLocaleString()} banks and services worldwide and the ${ti.popular.toLocaleString()} most-visited websites (updated ${ti.built}), on this device.`
    : "Loading the list of known banks and services…";

  const perm = N.canNotify() ? Notification.permission : "unsupported";
  $("#setNotif").innerHTML = `<div class="setting" style="padding-top:0">
    <div><div class="s-t">Deadline notifications</div><div class="s-d">${perm === "denied" ? "Blocked. Allow them from the address bar." : perm === "unsupported" ? "Not supported here. Reminders show inside Clarity." : "The day before and on the day something is due."}</div></div>
    <button class="switch" type="button" role="switch" id="setNotifSwitch" aria-checked="${perm === "granted"}" aria-label="Deadline notifications" ${perm === "unsupported" || perm === "denied" ? "disabled" : ""}></button></div>`;
  $("#setNotifSwitch")?.addEventListener("click", async (e) => {
    if (e.currentTarget.getAttribute("aria-checked") === "true") { N.toast("To turn notifications off, use the site settings in the address bar.", { type: "info" }); return; }
    if (await N.enableNotifications()) refreshSettings({ enableDevice });
  });

  const packs = await Off.listPacks();
  $("#setPacks").innerHTML = packs.length
    ? `<div class="dl-list">${packs.map((p) => `<div class="setting" style="padding:8px 0"><div><div class="s-t">${esc(p.lang)}</div><div class="s-d">${p.items.length} phrases, saved ${new Date(p.at).toLocaleDateString()}</div></div>
        <button class="btn btn-ghost btn-icon btn-sm" type="button" data-rm-pack="${esc(p.lang)}" aria-label="Remove ${esc(p.lang)} pack">${icon("trash")}</button></div>`).join("")}</div>`
    : `<p class="muted" style="font-size:13.5px">No packs yet. Download one from the Translator to use travel phrases without internet.</p>
       <a class="btn btn-outline btn-sm" href="#/translate" style="margin-top:10px">${icon("languages")}Open the Translator</a>`;
  $$("[data-rm-pack]").forEach((b) => (b.onclick = async () => { await Off.removePack(b.dataset.rmPack); N.toast(`Removed the ${b.dataset.rmPack} pack.`, { type: "info" }); refreshSettings({ enableDevice }); }));
}

function drawMine() {
  const list = myAccounts();
  const box = $("#setMine");
  if (!box) return;
  box.innerHTML = list.length
    ? list.map((m) => `<div class="setting" style="padding:8px 0"><div><div class="s-t">${esc(m.name)}</div><div class="s-d">${esc(m.domain)}</div></div>
        <button class="btn btn-ghost btn-icon btn-sm" type="button" data-rm-mine="${esc(m.domain)}" aria-label="Remove ${esc(m.name)}">${icon("trash")}</button></div>`).join("")
    : `<p class="muted" style="font-size:13.5px">None yet. Add your bank, mobile money or email provider.</p>`;
  $$("[data-rm-mine]", box).forEach((b) => (b.onclick = () => { saveMyAccounts(myAccounts().filter((m) => m.domain !== b.dataset.rmMine)); drawMine(); }));
}

function confirmClear() {
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog">
    <h3>Clear all data on this device?</h3>
    <p>This deletes your deadlines, offline language packs, saved and recent translations, and settings from this browser. It can't be undone.</p>
    <menu><button value="no" class="btn btn-outline">Cancel</button><button value="yes" class="btn btn-primary" style="background:hsl(var(--danger));border-color:hsl(var(--danger))">${icon("trash")}Clear everything</button></menu>
  </form>`;
  document.body.append(d);
  d.addEventListener("close", async () => {
    if (d.returnValue === "yes") {
      for (const k of LOCAL_KEYS) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
      try { await new Promise((res) => { const r = indexedDB.deleteDatabase("clarity"); r.onsuccess = r.onerror = r.onblocked = res; }); } catch { /* ignore */ }
      N.toast("All Clarity data on this device was cleared.", { type: "success" });
      setTimeout(() => location.replace("/"), 900);
    }
    d.remove();
  });
  d.showModal();
}
