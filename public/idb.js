// Tiny IndexedDB key-value store, shared by the page and the service worker
// (the service worker can't read localStorage). Everything stays on this device.
(function (root) {
  const DB = "clarity";
  const STORES = ["deadlines", "share", "packs", "tcache"];
  let dbp;
  function open() {
    dbp ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 2);
      req.onupgradeneeded = () => STORES.forEach((s) => req.result.objectStoreNames.contains(s) || req.result.createObjectStore(s));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const req = fn(s);
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
    });
  }
  root.clarityDB = {
    get: (store, key) => tx(store, "readonly", (s) => s.get(key)),
    set: (store, key, val) => tx(store, "readwrite", (s) => s.put(val, key)),
    del: (store, key) => tx(store, "readwrite", (s) => s.delete(key)),
    all: (store) => tx(store, "readonly", (s) => s.getAll()),
  };
})(self);
