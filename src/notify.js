// Toasts (in-app pop-ups), system notifications, and on-device deadline reminders.
import { icon } from "./ui/icons.js";
const db = () => self.clarityDB;

// ---------- Toasts ----------
let host;
const TOAST_ICON = { success: "success", error: "danger", warn: "warning", info: "info", remind: "bell-ring" };
export function toast(message, { type = "info", action, timeout = 4500 } = {}) {
  host ??= Object.assign(document.body.appendChild(document.createElement("div")), { className: "toasts" });
  host.setAttribute("role", "status");
  host.setAttribute("aria-live", "polite");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.innerHTML = `${icon(TOAST_ICON[type] || "info")}<span class="t-msg"></span>`;
  el.querySelector(".t-msg").textContent = message;
  if (action) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "t-act", textContent: action.label });
    b.onclick = () => { action.fn(); dismiss(); };
    el.append(b);
  }
  const x = Object.assign(document.createElement("button"), { type: "button", className: "t-x", innerHTML: icon("x", "size-4") });
  x.setAttribute("aria-label", "Dismiss");
  x.onclick = () => dismiss();
  el.append(x);
  host.append(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add("in"));
  let timer = timeout ? setTimeout(dismiss, timeout) : null;
  el.onmouseenter = () => clearTimeout(timer);
  el.onmouseleave = () => { if (timeout) timer = setTimeout(dismiss, 2000); };
  function dismiss() {
    el.classList.remove("in");
    setTimeout(() => el.remove(), 300);
  }
  return dismiss;
}

// ---------- System notifications ----------
export const canNotify = () => "Notification" in self;

/** Ask for permission. Must be called from a click. */
export async function enableNotifications() {
  if (!canNotify()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") {
    toast("Notifications are blocked for this site. Allow them from the lock icon in the address bar.", { type: "warn", timeout: 7000 });
    return false;
  }
  const ok = (await Notification.requestPermission()) === "granted";
  if (ok) {
    await registerBackgroundCheck();
    await notify("Reminders are on", "Clarity will remind you the day before and on the day something is due.", "clarity-welcome");
    await checkReminders({ toastToo: false });
  }
  return ok;
}

export async function notify(title, body, tag) {
  if (!canNotify() || Notification.permission !== "granted") return false;
  const opts = { body, tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: "/?deadlines=1" } };
  const reg = await navigator.serviceWorker?.getRegistration?.();
  if (reg) { await reg.showNotification(title, opts); return true; }
  try { new Notification(title, opts); return true; } catch { return false; }
}

/** Periodic Background Sync: lets an installed Clarity check deadlines even when closed. */
async function registerBackgroundCheck() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (!reg?.periodicSync) return false;
    const status = await navigator.permissions.query({ name: "periodic-background-sync" });
    if (status.state !== "granted") return false; // granted only to installed apps
    await reg.periodicSync.register("clarity-deadlines", { minInterval: 6 * 60 * 60 * 1000 });
    return true;
  } catch {
    return false;
  }
}

// ---------- Deadlines (stored only on this device) ----------
const listeners = new Set();
export const onDeadlinesChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const changed = async () => { const all = await listDeadlines(); listeners.forEach((fn) => fn(all)); };

export async function listDeadlines() {
  try {
    const all = (await db()?.all("deadlines")) || [];
    return all.sort((a, b) => a.due.localeCompare(b.due));
  } catch {
    return [];
  }
}

export async function addDeadline({ title, task, due }) {
  const id = `${due}:${task}`.slice(0, 200);
  await db().set("deadlines", id, { id, title, task, due, done: false, notified: {}, createdAt: Date.now() });
  changed();
  if (canNotify() && Notification.permission === "granted") checkReminders({ toastToo: false });
  return id;
}
export async function setDone(id, done = true) {
  const d = await db().get("deadlines", id);
  if (d) { d.done = done; await db().set("deadlines", id, d); changed(); }
}
export async function removeDeadline(id) { await db().del("deadlines", id); changed(); }

export const daysUntil = (iso) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00") - today) / 86400000);
};
export const whenLabel = (iso) => {
  const d = daysUntil(iso);
  if (d < 0) return `${-d} day${d === -1 ? "" : "s"} overdue`;
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d < 7) return `Due in ${d} days`;
  return new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

/** Fire due reminders (once each): the day before, and on the day. Runs on open and every 30 min. */
export async function checkReminders({ toastToo = true } = {}) {
  const items = (await listDeadlines()).filter((d) => !d.done);
  const soon = items.filter((d) => daysUntil(d.due) <= 1);
  for (const d of soon) {
    const n = daysUntil(d.due);
    const key = n <= 0 ? "day" : "before";
    if (d.notified?.[key]) continue;
    const title = n < 0 ? "Overdue" : n === 0 ? "Due today" : "Due tomorrow";
    const sent = await notify(`${title}: ${d.task}`, d.title || "From Clarity", `clarity-${d.id}-${key}`);
    if (!sent && toastToo) toast(`${title}: ${d.task}`, { type: "remind", timeout: 9000 });
    d.notified = { ...d.notified, [key]: true };
    await db().set("deadlines", d.id, d);
  }
  return soon.length;
}
