// Clarity service worker: offline app shell, the share target, and
// background deadline reminders. Everything it stores stays on this device.
importScripts("/idb.js?v=3");

const CACHE = "clarity-v5";
const SHELL = ["/", "/index.html", "/favicon.svg", "/icon-192.png", "/idb.js?v=3", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Share target: another app shared text, a link or a screenshot to Clarity.
  if (e.request.method === "POST" && url.pathname === "/share-target") {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const image = form.get("image");
      await self.clarityDB.set("share", "latest", {
        title: form.get("title") || "",
        text: form.get("text") || "",
        url: form.get("url") || "",
        image: image && image.size ? image : null,
      });
      return Response.redirect("/?shared=1", 303);
    })());
    return;
  }

  // Only cache our own static GETs. AI and Firebase calls always go to the network.
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  if (e.request.mode === "navigate") {
    // Network first for the page, cached copy when offline.
    // A navigation request can't be re-fetched with options (Chrome throws), which silently fell back to
    // the cached page. Fetch the page by its address instead, revalidating with the server.
    e.respondWith(
      fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" })
        .then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put("/", res.clone())); return res; })
        .catch(() => caches.match("/")),
    );
    return;
  }

  // Un-versioned files (idb.js, manifest, icons) change between releases: network first, cache when offline.
  if (!url.pathname.startsWith("/assets/")) {
    e.respondWith(
      fetch(e.request, { cache: "no-cache" }) // revalidate: never trust the browser's HTTP cache here
        .then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone())); return res; })
        .catch(() => caches.match(e.request)),
    );
    return;
  }

  // Hashed build files never change under the same name: cache first.
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});

// ---------- Background reminders (Periodic Background Sync, installed app) ----------
const daysUntil = (iso) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - today) / 86400000);
};

async function checkDeadlines() {
  const items = ((await self.clarityDB.all("deadlines")) || []).filter((d) => !d.done);
  for (const d of items) {
    const n = daysUntil(d.due);
    if (n > 1) continue;
    const key = n <= 0 ? "day" : "before";
    if (d.notified?.[key]) continue;
    const title = n < 0 ? "Overdue" : n === 0 ? "Due today" : "Due tomorrow";
    await self.registration.showNotification(`${title}: ${d.task}`, {
      body: d.title || "From Clarity",
      tag: `clarity-${d.id}-${key}`,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: "/?deadlines=1" },
    });
    d.notified = { ...d.notified, [key]: true };
    await self.clarityDB.set("deadlines", d.id, d);
  }
}

self.addEventListener("periodicsync", (e) => {
  if (e.tag === "clarity-deadlines") e.waitUntil(checkDeadlines());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = e.notification.data?.url || "/";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((w) => new URL(w.url).origin === location.origin);
    if (win) { await win.focus(); return win.navigate(target); }
    return self.clients.openWindow(target);
  })());
});
