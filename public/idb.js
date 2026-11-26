// Tiny IndexedDB key-value store, shared by the page and the service worker
// (the service worker can't read localStorage). Everything stays on this device.
(function (root) {
  const DB = "clarity";
  const STORES = ["deadlines", "share", "packs", "tcache"];
  let dbp;

  // Opens the database and repairs it: whatever version a visitor's browser has
  // (from an older Clarity), any missing store is added with a version bump.
  function openAt(version) {
    return new Promise((resolve, reject) => {
      const req = version ? indexedDB.open(DB, version) : indexedDB.open(DB);
      req.onupgradeneeded = () => STORES.forEach((s) => req.result.objectStoreNames.contains(s) || req.result.createObjectStore(s));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error("Clarity's storage is busy in another tab. Close other Clarity tabs and try again."));
    });
  }
  async function openRepaired() {
    let db = await openAt();
    if (STORES.every((s) => db.objectStoreNames.contains(s))) return db;
    const next = db.version + 1;
    db.close();
    db = await openAt(next);
    return db;
  }
  function open() {
    dbp ??= openRepaired().then((db) => {
      db.onversionchange = () => { db.close(); dbp = null; }; // let a newer tab upgrade
      return db;
    }).catch((e) => { dbp = null; throw e; });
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
