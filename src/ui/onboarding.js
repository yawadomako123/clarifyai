// First-run tour: three short steps, skippable, shown once per device.
import { icon, store, esc } from "./core.js";

const KEY = "clarity-onboarded";

const STEPS = [
  {
    icon: "scan",
    title: "Understand anything you receive",
    body: "Paste, snap or share a text, email, letter or bill. Clarity tells you if it's safe, what it means, how to reply and what's due.",
    points: [["shield-check", "Scam check with a risk score"], ["send", "Ready-to-send replies"], ["calendar-clock", "Deadlines and reminders"]],
  },
  {
    icon: "lock",
    title: "Your details stay on your device",
    body: "Before any AI sees your message, the Privacy Shield swaps names, numbers and addresses for placeholders, right on your device. The Privacy ledger shows exactly what was sent.",
    points: [["fingerprint", "Masked on your device"], ["radar", "Links and QR codes checked without AI"], ["eye", "See every request in the ledger"]],
  },
  {
    icon: "wifi-off",
    title: "Works on your device, even offline",
    body: "In desktop Chrome, Gemini Nano runs the AI on your computer. Anywhere, you can download translator packs for travel and keep using the X-ray offline.",
    points: [["cpu", "On-device AI with Gemini Nano"], ["download", "Offline language packs"], ["languages", "A translator built for travel"]],
  },
];

export const hasOnboarded = () => store.get(KEY) === "1";

/** Show the tour. `actions` = { device: () => {...} | null } adds an "Enable on-device AI" button on the last step. */
export function showOnboarding(actions = {}) {
  let step = 0;
  const d = document.createElement("dialog");
  d.className = "onboard";
  d.setAttribute("aria-labelledby", "obTitle");
  document.body.append(d);

  const finish = () => { store.set(KEY, "1"); d.close(); };
  d.addEventListener("close", () => { store.set(KEY, "1"); d.remove(); });

  function draw() {
    const s = STEPS.at(step);
    const last = step === STEPS.length - 1;
    d.innerHTML = `
      <div class="ob-art"><span class="ob-icon">${icon(s.icon)}</span></div>
      <div class="ob-body">
        <div class="ob-dots" aria-label="Step ${step + 1} of ${STEPS.length}">${STEPS.map((_, i) => `<span class="${i === step ? "on" : ""}"></span>`).join("")}</div>
        <h3 id="obTitle">${esc(s.title)}</h3>
        <p>${esc(s.body)}</p>
        <ul class="clean ob-points">${s.points.map(([ic, t]) => `<li>${icon(ic)}<span>${esc(t)}</span></li>`).join("")}</ul>
        <menu>
          <button type="button" class="btn btn-ghost" data-skip>${last ? "Close" : "Skip"}</button>
          <span style="flex:1"></span>
          ${step ? `<button type="button" class="btn btn-outline" data-back>Back</button>` : ""}
          ${last && actions.device ? `<button type="button" class="btn btn-outline" data-device>${icon("cpu")}Enable on-device AI</button>` : ""}
          <button type="button" class="btn btn-primary" data-next>${last ? "Get started" : "Next"}${last ? "" : icon("arrow-right")}</button>
        </menu>
      </div>`;
    d.querySelector("[data-skip]").onclick = finish;
    d.querySelector("[data-back]")?.addEventListener("click", () => { step--; draw(); });
    d.querySelector("[data-next]").onclick = () => { if (last) finish(); else { step++; draw(); } };
    d.querySelector("[data-device]")?.addEventListener("click", () => { finish(); actions.device(); });
    d.querySelector("[data-next]").focus();
  }
  d.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" && step < STEPS.length - 1) { step++; draw(); }
    if (e.key === "ArrowLeft" && step > 0) { step--; draw(); }
  });
  draw();
  d.showModal();
}
