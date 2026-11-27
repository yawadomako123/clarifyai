// Clarity extension background (service worker). It sleeps until a message or a click
// wakes it: no polling. It routes Live Shield checks to the on-device engine, counts
// threats on the toolbar badge, and handles the right-click menu.

// ---------- Right-click menu ----------
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "clarify-selection", title: "Clarify this", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "clarify-link", title: "Check this link with Clarity", contexts: ["link"] });
});

async function openPanelWith(windowId, tabId, text, kind) {
  // Open first, while the click's user gesture is still valid, then hand over the text.
  await chrome.sidePanel.open(tabId ? { tabId } : { windowId });
  await chrome.storage.session.set({ pending: { text, kind, at: Date.now() } });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const text = info.menuItemId === "clarify-link" ? info.linkUrl : info.selectionText;
  if (text) openPanelWith(tab.windowId, tab.id, text, info.menuItemId).catch(() => {});
});
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// ---------- Live Shield ----------
let creating;
async function ensureEngine() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["DOM_PARSER"],
    justification: "Runs Clarity's on-device AI (Gemini Nano) to check messages for scams without sending them anywhere.",
  }).finally(() => { creating = null; });
  await creating;
}

const today = () => new Date().toISOString().slice(0, 10);
async function countThreat(tabId, kind) {
  const { stats = { day: today(), blocked: 0, total: 0, byKind: {} } } = await chrome.storage.local.get("stats");
  if (stats.day !== today()) { stats.day = today(); stats.blocked = 0; }
  stats.blocked += 1;
  stats.total += 1;
  stats.byKind[kind] = (stats.byKind[kind] || 0) + 1;
  await chrome.storage.local.set({ stats });
  if (tabId != null) {
    const { tabCounts = {} } = await chrome.storage.session.get("tabCounts");
    tabCounts[tabId] = (tabCounts[tabId] || 0) + 1;
    await chrome.storage.session.set({ tabCounts });
    chrome.action.setBadgeBackgroundColor({ tabId, color: "#dc2626" });
    chrome.action.setBadgeText({ tabId, text: String(tabCounts[tabId]) });
  }
}

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg?.target === "offscreen") return; // meant for the engine
  // Work for the engine: email verdicts, sign-in page checks, link checks.
  if (["analyze", "checkPage", "checkLinks"].includes(msg?.type)) {
    chrome.storage.local.get({ liveShieldCloud: false, myAccounts: [] })
      .then(async (cfg) => {
        await ensureEngine();
        return chrome.runtime.sendMessage({ ...msg, target: "offscreen", allowCloud: cfg.liveShieldCloud, mine: cfg.myAccounts });
      })
      .then(send)
      .catch((e) => send({ mode: "xray-only", level: "ok", error: String(e?.message || e) }));
    return true;
  }
  if (msg?.type === "threat") { countThreat(sender.tab?.id, msg.kind); return; }
  if (msg?.type === "openPanel" && sender.tab) {
    openPanelWith(sender.tab.windowId, sender.tab.id, msg.text, "clarify-selection").catch(() => {});
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== "loading") return;
  const { tabCounts = {} } = await chrome.storage.session.get("tabCounts");
  if (tabCounts[tabId]) { delete tabCounts[tabId]; await chrome.storage.session.set({ tabCounts }); }
  chrome.action.setBadgeText({ tabId, text: "" });
});
