// Privacy ledger: a visible record of every AI request and where it ran.
const listeners = new Set();
const entries = [];
let nextId = 1;

export const ledger = {
  entries,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  start({ label, mode, payload, hasImage }) {
    const e = { id: nextId++, label, mode, payload, hasImage, status: "running", source: null, at: new Date() };
    entries.unshift(e);
    emit();
    return e;
  },
  finish(e, source) { e.status = "done"; e.source = source; emit(); },
  fail(e, err) { e.status = "error"; e.error = String(err?.message || err); emit(); },
  clear() { entries.length = 0; emit(); },
};

function emit() { for (const fn of listeners) fn(entries); }
