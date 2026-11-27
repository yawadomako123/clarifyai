// Clarity Live Shield: runs inside every page, on this device.
//  1. Login guard: a page that calls itself a brand on someone else's domain can't
//     take your password: focusing a password box shows a full-screen warning.
//  2. Link guard: clicking a link the X-ray finds dangerous asks you first.
//  3. Mail watcher (Gmail, Outlook, Clarity's demo inbox): each opened email gets a
//     verdict banner. The AI runs in the extension on Gemini Nano; nothing goes to
//     the cloud unless you allowed it.
import { xray, analyzeLink, pageClaim, registrable } from "../../src/xray.js";

(async function liveShield() {
  if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
  const host = location.hostname;
  const cfg = await chrome.storage.local.get({ liveShield: true, trusted: [] });
  if (!cfg.liveShield || cfg.trusted.includes(host)) return;

  // ---------- Shadow-DOM UI (pages can't restyle or read it) ----------
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, -apple-system, sans-serif; }
    .overlay { position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; padding: 20px;
      background: rgba(10, 10, 14, .78); backdrop-filter: blur(6px); animation: fade .25s ease-out; }
    .panel { width: min(520px, 100%); background: #fff; color: #111; border-radius: 20px; overflow: hidden;
      box-shadow: 0 40px 100px -20px rgba(0,0,0,.6); animation: pop .35s cubic-bezier(.2,1.3,.4,1); }
    .head { background: linear-gradient(135deg, #dc2626, #9f1239); color: #fff; padding: 22px 24px; display: flex; gap: 14px; align-items: center; }
    .head svg { width: 40px; height: 40px; flex: none; }
    .head h2 { margin: 0; font-size: 20px; line-height: 1.25; letter-spacing: -.01em; }
    .head small { display: block; color: #fef2f2; font-size: 12.5px; margin-top: 2px; font-weight: 500; }
    .body { padding: 20px 24px 22px; font-size: 14.5px; line-height: 1.55; }
    .body p { margin: 0 0 12px; }
    .addr { display: grid; gap: 6px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 12px 14px; margin: 0 0 14px; font-size: 13.5px; }
    .addr b { font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
    .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    button { font: 600 14px/1 inherit; border-radius: 11px; padding: 12px 16px; cursor: pointer; border: 1px solid transparent; }
    button:focus-visible { outline: 2px solid #4f46e5; outline-offset: 2px; }
    .primary { background: #111; color: #fff; }
    .ghost { background: transparent; color: #4b5563; border: 0; padding: 8px; font-weight: 500; font-size: 12.5px; text-decoration: underline; }
    .brand { margin-left: auto; display: inline-flex; gap: 6px; align-items: center; font-size: 12px; color: #4b5563; }
    .banner { margin: 8px 0 12px; border-radius: 14px; padding: 12px 14px; display: flex; gap: 12px; align-items: flex-start; font-size: 14px; line-height: 1.45; border: 1px solid; animation: fade .3s ease-out; }
    .banner svg { width: 22px; height: 22px; flex: none; margin-top: 1px; }
    .banner b { display: block; font-size: 14.5px; margin-bottom: 2px; }
    .banner .meta { margin-top: 6px; font-size: 12px; opacity: .8; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .banner .meta button { font-size: 12px; padding: 5px 9px; border-radius: 8px; background: rgba(0,0,0,.06); border: 1px solid rgba(0,0,0,.08); color: inherit; }
    .scam { background: #fef2f2; border-color: #fca5a5; color: #7f1d1d; }
    .caution { background: #fffbeb; border-color: #fcd34d; color: #78350f; }
    .safe { background: #f0fdf4; border-color: #86efac; color: #14532d; padding: 8px 12px; font-size: 13px; }
    .pending { background: #f5f5f7; border-color: #e5e7eb; color: #374151; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; display: inline-block; animation: pulse 1s infinite alternate; }
    .warnbar { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); z-index: 2147483647; width: min(640px, calc(100vw - 24px));
      display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; background: #fffbeb; color: #78350f; border: 1px solid #fcd34d;
      box-shadow: 0 20px 50px -20px rgba(0,0,0,.45); font-size: 14px; line-height: 1.45; animation: pop .3s ease-out; }
    .warnbar svg { width: 22px; height: 22px; flex: none; }
    .warnbar b { display: block; }
    .warnbar button { margin-left: auto; background: transparent; border: 0; color: inherit; font-size: 20px; padding: 0 4px; cursor: pointer; }
    @keyframes fade { from { opacity: 0; } }
    @keyframes pop { from { opacity: 0; transform: translateY(10px) scale(.96); } }
    @keyframes pulse { to { opacity: .3; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  `;
  const ICON = {
    shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>`,
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function mount(where = document.documentElement, position = "append") {
    const hostEl = document.createElement("clarity-shield");
    const root = hostEl.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>${CSS}</style>`;
    if (position === "before") where.before(hostEl); else where.append(hostEl);
    return { hostEl, root };
  }
  const report = (kind) => chrome.runtime.sendMessage({ type: "threat", kind }).catch(() => {});

  // ---------- 1. Login guard ----------
  const identity = () => [
    document.title,
    ...[...document.querySelectorAll("h1, h2")].slice(0, 3).map((e) => e.textContent),
    ...[...document.querySelectorAll("header img[alt], img[alt*='logo' i], [class*='logo' i] img[alt]")].slice(0, 5).map((e) => e.alt),
  ];
  const urlRisk = analyzeLink(location.href);
  let loginWarned = false;
  function loginThreat() {
    const claim = pageClaim(identity(), host);
    if (claim) return { title: `This page is pretending to be ${claim.brand}`, real: claim.real, official: claim.official };
    if (urlRisk.risk === "high") return { title: "This page's address is a fake", real: urlRisk.real, official: null, why: urlRisk.findings[0]?.text };
    return null;
  }
  function wireOverlay(hostEl, root, returnFocus) {
    const btns = [...root.querySelectorAll("button")];
    const close = () => { removeEventListener("keydown", onKey, true); hostEl.remove(); returnFocus?.focus?.(); };
    const onKey = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
      if (ev.key === "Tab" && btns.length > 1) {
        const cur = root.activeElement;
        const idx = btns.indexOf(cur);
        const next = idx < 0 ? 0 : (idx + (ev.shiftKey ? -1 : 1) + btns.length) % btns.length;
        ev.preventDefault();
        btns[next].focus();
      }
    };
    addEventListener("keydown", onKey, true);
    btns[0]?.focus();
    return close;
  }

  function blockLogin(t, input) {
    loginWarned = true;
    input?.blur();
    report("login");
    const { hostEl, root } = mount();
    root.innerHTML += `<div class="overlay" role="alertdialog" aria-modal="true" aria-labelledby="t">
      <div class="panel">
        <div class="head">${ICON.shield}<div><h2 id="t">${esc(t.title)}</h2><small>Clarity stopped you before you typed your password</small></div></div>
        <div class="body">
          <div class="addr"><span>You are on <b>${esc(t.real)}</b></span>${t.official ? `<span>The real site is <b>${esc(t.official)}</b></span>` : ""}</div>
          <p>${esc(t.why || "Fake sign-in pages copy a brand's look to steal passwords and card details. Don't enter anything here.")}</p>
          <div class="row">
            <button class="primary" data-a="leave">Get me out of here</button>
            <button class="ghost" data-a="trust">I trust this site</button>
            <span class="brand">${ICON.check.replace("<svg", '<svg width="14" height="14"')} Clarity Live Shield</span>
          </div>
        </div>
      </div></div>`;
    const close = wireOverlay(hostEl, root, input);
    root.querySelector('[data-a="leave"]').onclick = () => { close(); location.href = t.official ? `https://${t.official}` : "about:blank"; };
    root.querySelector('[data-a="trust"]').onclick = async () => {
      const { trusted } = await chrome.storage.local.get({ trusted: [] });
      await chrome.storage.local.set({ trusted: [...new Set([...trusted, host])] });
      close();
    };
  }
  function warnBar(r) {
    if (loginWarned) return;
    loginWarned = true;
    const { hostEl, root } = mount();
    root.innerHTML += `<div class="warnbar" role="alert">${ICON.shield}<div><b>Check the address before you sign in</b>
      This page mentions ${esc(r.brand)}, but you're on <b style="display:inline">${esc(r.real)}</b>. ${esc(r.brand)}'s main site is <b style="display:inline">${esc(r.official)}</b>.</div>
      <button aria-label="Dismiss">×</button></div>`;
    root.querySelector("button").onclick = () => hostEl.remove();
  }
  async function guardPassword(input) {
    if (loginWarned) return;
    const t = loginThreat();
    if (t) { blockLogin(t, input); return; }
    // The full Trust Index (thousands of organisations + your own accounts) lives in the extension.
    const r = await chrome.runtime.sendMessage({ type: "checkPage", texts: identity(), host, url: location.href }).catch(() => null);
    if (r?.level === "block") {
      const title = r.reason === "mine" ? `This isn't your ${r.brand} site` : r.reason === "free-host" ? `Fake ${r.brand} page on a free website builder` : r.brand ? `This page is pretending to be ${r.brand}` : "This page's address is a fake";
      const why = r.reason === "free-host" ? "Real banks and services never ask for your password on a free website builder." : r.why;
      blockLogin({ title, real: r.real, official: r.official, why }, input);
    } else if (r?.level === "warn") warnBar(r);
  }
  document.addEventListener("focusin", (e) => {
    if (loginWarned || !(e.target instanceof HTMLInputElement) || e.target.type !== "password") return;
    guardPassword(e.target);
  }, true);
  // A password box that's already focused when the page loads.
  if (document.activeElement?.type === "password") guardPassword(document.activeElement);

  // ---------- 2. Link guard ----------
  const risky = new Map(); // href -> { risk, real, why } from the Trust Index
  const asked = new Set();
  async function precheckLinks() {
    const urls = [];
    for (const a of document.querySelectorAll("a[href]")) {
      let u;
      try { u = new URL(a.href, location.href); } catch { continue; }
      if (!/^https?:$/.test(u.protocol) || u.hostname === host || asked.has(u.href)) continue;
      asked.add(u.href);
      urls.push(u.href);
      if (urls.length >= 150) break;
    }
    if (!urls.length) return;
    const r = await chrome.runtime.sendMessage({ type: "checkLinks", urls }).catch(() => null);
    for (const [u, v] of Object.entries(r || {})) risky.set(u, v);
  }
  let linkTimer;
  const schedulePrecheck = () => { clearTimeout(linkTimer); linkTimer = setTimeout(precheckLinks, 900); };
  schedulePrecheck();
  new MutationObserver(schedulePrecheck).observe(document.body || document.documentElement, { childList: true, subtree: true });

  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a || e.defaultPrevented) return;
    let url;
    try { url = new URL(a.href, location.href); } catch { return; }
    if (!/^https?:$/.test(url.protocol) || url.hostname === host) return;
    const local = analyzeLink(a.getAttribute("href").startsWith("http") ? a.getAttribute("href") : url.href);
    const known = risky.get(url.href);
    const r = local.risk === "high" ? local : known?.risk === "high" ? { real: known.real, findings: [{ text: known.why }] } : null;
    if (!r) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    report("link");
    const { hostEl, root } = mount();
    root.innerHTML += `<div class="overlay" role="alertdialog" aria-modal="true" aria-labelledby="t">
      <div class="panel">
        <div class="head">${ICON.shield}<div><h2 id="t">Stop: this link is a fake</h2><small>Checked on your device by Clarity Live Shield</small></div></div>
        <div class="body">
          <div class="addr"><span>It really opens <b>${esc(r.real)}</b></span></div>
          <p>${esc(r.findings[0]?.text || "This link uses tricks scammers use.")}</p>
          <div class="row"><button class="primary" data-a="back">Don't open it</button><button class="ghost" data-a="open">Open anyway</button></div>
        </div>
      </div></div>`;
    const close = wireOverlay(hostEl, root, a);
    root.querySelector('[data-a="back"]').onclick = close;
    root.querySelector('[data-a="open"]').onclick = () => { close(); window.open(url.href, "_blank", "noopener"); };
  }, true);

  // ---------- 3. Mail watcher ----------
  const MAIL = [
    { test: () => host === "mail.google.com", sel: "div.a3s" },
    { test: () => /^outlook\.(live|office|office365)\.com$/.test(host), sel: '[aria-label="Message body"]' },
    { test: () => true, sel: "[data-clarity-mail]" }, // Clarity's demo inbox
  ].filter((m) => m.test());
  const seen = new WeakSet();

  function banner(el) {
    const { hostEl, root } = mount(el, "before");
    const box = document.createElement("div");
    root.append(box);
    return {
      hostEl,
      set: (cls, html, text) => {
        box.className = `banner ${cls}`;
        box.innerHTML = html;
        // "Open in Clarity" hands the email to the side panel (a click, so Chrome allows opening it).
        box.querySelector('[data-a="open"]')?.addEventListener("click", () => chrome.runtime.sendMessage({ type: "openPanel", text }).catch(() => {}));
      },
    };
  }

  // Links whose visible text shows one address but open another ("paypal.com" -> evil.top).
  function disguisedLinks(el) {
    const out = [];
    for (const a of el.querySelectorAll("a[href]")) {
      const shown = a.textContent.trim();
      if (!/^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(shown)) continue;
      try {
        const shownHost = new URL(/^https?:/i.test(shown) ? shown : "https://" + shown).hostname;
        const realHost = new URL(a.href).hostname;
        if (registrable(shownHost) !== registrable(realHost)) out.push(`The link text says ${registrable(shownHost)} but it really opens ${registrable(realHost)}.`);
      } catch { /* not a URL */ }
    }
    return out;
  }

  async function check(el) {
    const visible = el.innerText.trim();
    if (visible.length < 20) return;
    seen.add(el);
    // Check where links really point, not just their visible words ("Verify my account now").
    const hrefs = [...new Set([...el.querySelectorAll("a[href]")].map((a) => a.href).filter((h) => /^https?:/i.test(h)))];
    const text = hrefs.length ? `${visible}

Links in this email: ${hrefs.join(" ")}` : visible;
    const xr = xray(text);
    const disguised = disguisedLinks(el);
    if (disguised.length) { xr.risk = "high"; xr.invisible = [...xr.invisible, ...disguised.map((t) => ({ level: "high", text: t }))]; }
    const b = banner(el);
    const xrLine = disguised[0] || xr.links.filter((l) => l.risk !== "low").map((l) => l.findings[0]?.text).filter(Boolean)[0];
    if (xr.risk === "high") { b.set("scam", `${ICON.shield}<div><b>Likely a scam</b>${esc(xrLine || xr.invisible[0]?.text || "")}<div class="meta">Checking the whole message on your device <span class="dot"></span></div></div>`); report("mail"); }
    else b.set("pending", `${ICON.check}<div><b>Clarity is checking this email</b><div class="meta">On your device <span class="dot"></span></div></div>`);

    const res = await chrome.runtime.sendMessage({ type: "analyze", text: text.slice(0, 4000) }).catch(() => null);
    const engineHigh = res?.risk === "high";
    const engineWhy = res?.links?.find((l) => l.risk === "high")?.why;
    let verdict = res?.verdict || (xr.risk === "high" || engineHigh ? "scam" : xr.risk === "medium" || res?.risk === "medium" ? "caution" : "safe");
    if ((xr.risk === "high" || engineHigh) && verdict === "safe") verdict = "caution";
    const ai = res?.mode === "ai";
    const where = ai ? (res.source === "on_device" ? "Gemini Nano on your device" : "Gemini in the cloud, masked") : "Link and hidden-character check on your device";
    const reason = res?.reason || xrLine || engineWhy || (verdict === "safe" ? "No warning signs found." : "Something here looks unusual.");
    if (verdict === "scam") {
      if (xr.risk !== "high") report("mail");
      b.set("scam", `${ICON.shield}<div><b>Likely a scam${res?.kind ? `: ${esc(res.kind)}` : ""}</b>${esc(reason)}<div class="meta">Don't click links, reply or pay. · ${esc(where)} <button data-a="open">Open in Clarity</button></div></div>`, text);
    } else if (verdict === "caution") {
      b.set("caution", `${ICON.shield}<div><b>Be careful</b>${esc(reason)}<div class="meta">${esc(where)} <button data-a="open">Open in Clarity</button></div></div>`, text);
    } else {
      // Without AI the check only covers links and hidden tricks, so it doesn't claim "safe".
      b.set("safe", ai
        ? `${ICON.check}<div><b style="display:inline">Checked by Clarity: looks safe.</b> <span style="opacity:.8">${esc(where)}</span></div>`
        : `${ICON.check}<div><b style="display:inline">No dangerous links or hidden tricks found.</b> <span style="opacity:.8">${esc(where)}</span></div>`);
    }
  }

  let timer;
  const scan = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const m of MAIL) for (const el of document.querySelectorAll(m.sel)) if (!seen.has(el) && el.offsetParent) check(el);
    }, 450);
  };
  if (MAIL.length) {
    new MutationObserver(scan).observe(document.body || document.documentElement, { childList: true, subtree: true });
    scan();
  }
})();
