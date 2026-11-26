// Builds safe HTML for the original message with phrases highlighted.
export const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param text  the original message
 * @param marks [{ quote, cls, title }]  phrases to highlight (matched case- and whitespace-insensitively)
 * @returns { html, found } html is fully escaped; found lists the marks that matched
 */
export function highlight(text, marks) {
  const ranges = [];
  const found = [];
  for (const m of marks) {
    const q = String(m.quote || "").trim();
    if (q.length < 2) continue;
    const re = new RegExp(q.split(/\s+/).map(reEsc).join("\\s+"), "gi");
    let hit = false;
    for (const r of text.matchAll(re)) {
      const start = r.index, end = r.index + r[0].length;
      if (ranges.some((x) => start < x.end && end > x.start)) continue;
      ranges.push({ start, end, cls: m.cls, title: m.title });
      hit = true;
    }
    if (hit) found.push(m);
  }
  ranges.sort((a, b) => a.start - b.start);
  let html = "";
  let pos = 0;
  for (const r of ranges) {
    html += esc(text.slice(pos, r.start));
    html += `<mark class="${esc(r.cls)}" title="${esc(r.title)}">${esc(text.slice(r.start, r.end))}</mark>`;
    pos = r.end;
  }
  html += esc(text.slice(pos));
  return { html, found };
}
