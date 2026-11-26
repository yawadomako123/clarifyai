// Deadlines page: everything Clarity found that's due, with reminders.
import { $, $$, esc, icon } from "../ui/core.js";
import * as N from "../notify.js";

export function renderDeadlines(root) {
  root.innerHTML = `
  <header class="page-head">
    <span class="eyebrow reveal"><span class="pill">${icon("lock")}Private</span>Saved only on this device</span>
    <h1 class="reveal" style="--i:1;margin-top:16px">Deadlines</h1>
    <p class="reveal" style="--i:2">Bills, letters and notices you've clarified that need action. Clarity reminds you the day before and on the day.</p>
  </header>
  <section class="dl-grid">
    <div style="grid-column:span 8;min-width:0;--i:3" class="reveal">
      <div class="dl-list" id="dlList"></div>
    </div>
    <aside style="grid-column:span 4;display:grid;gap:16px;align-content:start;min-width:0">
      <div class="card card-pad reveal" style="--i:3">
        <div class="card-head"><span class="icon-tile">${icon("clock")}</span><h2>Next up</h2></div>
        <div id="nextUp"></div>
      </div>
      <div class="card card-pad reveal" style="--i:4">
        <div class="card-head"><span class="icon-tile">${icon("bell")}</span><h2>Reminders</h2></div>
        <div id="dlSettings"></div>
      </div>
    </aside>
  </section>`;
  N.onDeadlinesChange(draw);
  draw();
}

async function draw(all) {
  all ??= await N.listDeadlines();
  const list = $("#dlList");
  if (!list) return;
  const open = all.filter((d) => !d.done);
  list.innerHTML = all.length
    ? all.map((d, i) => {
        const n = N.daysUntil(d.due);
        const cls = d.done ? "done" : n < 0 ? "overdue" : n <= 1 ? "soon" : "";
        return `<div class="dl-item ${cls}" style="--i:${i}">
          <button class="checkbox" type="button" role="checkbox" aria-checked="${d.done}" data-done="${esc(d.id)}" aria-label="Mark as done">${icon("check")}</button>
          <div style="min-width:0"><div class="task">${esc(d.task)}</div><div class="from">${esc(d.title || "")}</div></div>
          <span class="when">${d.done ? "Done" : esc(N.whenLabel(d.due))}</span>
          <button class="btn btn-ghost btn-icon btn-sm" type="button" data-del="${esc(d.id)}" aria-label="Delete">${icon("trash")}</button>
        </div>`;
      }).join("")
    : `<div class="card card-pad"><div class="empty" style="border:0">
        <div style="display:grid;place-items:center;gap:10px">
          <span class="icon-tile" style="width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:hsl(var(--muted))">${icon("calendar-clock", "size-5")}</span>
          <strong style="color:hsl(var(--foreground))">No deadlines yet</strong>
          <span>Clarify a bill, letter or notice and choose <em>Remind me</em>.</span>
          <a class="btn btn-outline btn-sm" href="#/">${icon("scan")}Clarify something</a>
        </div></div></div>`;

  const next = open[0];
  $("#nextUp").innerHTML = next
    ? `<div class="days">${Math.max(0, N.daysUntil(next.due))}<span class="muted" style="font-size:15px;font-weight:500;letter-spacing:0"> day${Math.abs(N.daysUntil(next.due)) === 1 ? "" : "s"}</span></div>
       <p style="margin-top:8px;font-weight:500">${esc(next.task)}</p>
       <p class="muted" style="font-size:13px">${esc(N.whenLabel(next.due))}${open.length > 1 ? `, plus ${open.length - 1} more` : ""}</p>`
    : `<p class="muted">Nothing due. You're all caught up.</p>`;

  const perm = N.canNotify() ? Notification.permission : "unsupported";
  $("#dlSettings").innerHTML = `
    <div class="setting">
      <div><div class="s-t">Notifications</div><div class="s-d">${perm === "denied" ? "Blocked. Allow them from the address bar." : perm === "unsupported" ? "Not supported here. Reminders show inside Clarity." : "The day before and on the day."}</div></div>
      <button class="switch" type="button" role="switch" id="notifSwitch" aria-checked="${perm === "granted"}" aria-label="Notifications" ${perm === "unsupported" || perm === "denied" ? "disabled" : ""}></button>
    </div>
    <div class="setting">
      <div><div class="s-t">Background checks</div><div class="s-d">Install Clarity as an app so reminders arrive even when it's closed.</div></div>
    </div>`;
  $("#notifSwitch")?.addEventListener("click", async (e) => {
    if (e.currentTarget.getAttribute("aria-checked") === "true") {
      N.toast("To turn notifications off, use the site settings in the address bar.", { type: "info" });
      return;
    }
    if (await N.enableNotifications()) draw();
  });

  $$("[data-done]", list).forEach((b) => (b.onclick = () => {
    const done = b.getAttribute("aria-checked") !== "true";
    N.setDone(b.dataset.done, done);
    if (done) N.toast("Marked as done.", { type: "success", timeout: 2000 });
  }));
  $$("[data-del]", list).forEach((b) => (b.onclick = () => N.removeDeadline(b.dataset.del)));
}
