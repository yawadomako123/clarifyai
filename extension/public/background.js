// Clarity extension: right-click menu that sends selected text or a link to the side panel.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "clarify-selection", title: "Clarify this", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "clarify-link", title: "Check this link with Clarity", contexts: ["link"] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const text = info.menuItemId === "clarify-link" ? info.linkUrl : info.selectionText;
  if (!text) return;
  // Open first (must happen in the click's user gesture), then hand over the text.
  await chrome.sidePanel.open({ windowId: tab.windowId });
  await chrome.storage.session.set({ pending: { text, kind: info.menuItemId, at: Date.now() } });
});

// Toolbar button opens the side panel too.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
