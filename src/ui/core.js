// Small UI helpers shared by every page.
import { icon } from "./icons.js";
export { icon };
export { esc } from "../highlight.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const skeleton = (lines = 3) => `<div class="skeleton">${"<span></span>".repeat(lines)}</div>`;

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};
export { store };

// ---------- Theme: system | light | dark ----------
const media = matchMedia("(prefers-color-scheme: dark)");
export const themePref = () => store.get("clarity-theme") || "system";
export function applyTheme(pref = themePref()) {
  const dark = pref === "dark" || (pref === "system" && media.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0a0a0c" : "#ffffff");
}
export function setTheme(pref) {
  store.set("clarity-theme", pref);
  // Smooth cross-fade between themes where supported.
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(() => applyTheme(pref));
  } else applyTheme(pref);
}
media.addEventListener("change", () => themePref() === "system" && applyTheme());

// ---------- Pointer spotlight on cards ----------
export function initSpotlight() {
  document.addEventListener("pointermove", (e) => {
    const card = e.target.closest?.(".card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });
}

// ---------- Sliding indicator for segmented controls ----------
export function moveIndicator(container, active) {
  const ind = container.querySelector(":scope > .indicator, :scope > .nav-indicator");
  if (!ind || !active) return;
  ind.style.left = `${active.offsetLeft}px`;
  ind.style.width = `${active.offsetWidth}px`;
}

/** Animate a number counting up. */
export function countUp(el, to, ms = 900) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = to; return; }
  const start = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - start) / ms);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Enable Left/Right/Home/End keyboard navigation across buttons in a tablist or radiogroup. */
export function wireArrowNav(container, selector = "button") {
  if (!container) return;
  container.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const items = $$(selector, container);
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    items[next].focus();
    items[next].click();
  });
}
