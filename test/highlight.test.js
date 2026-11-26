import { test } from "node:test";
import assert from "node:assert/strict";
import { highlight } from "../src/highlight.js";

test("highlights quotes case- and whitespace-insensitively", () => {
  const { html, found } = highlight("Pay   NOW or lose it", [{ quote: "pay now", cls: "t-urgency", title: "Urgency" }]);
  assert.equal(html, '<mark class="t-urgency" title="Urgency">Pay   NOW</mark> or lose it');
  assert.equal(found.length, 1);
});

test("escapes HTML in the message and never lets it through", () => {
  const { html } = highlight('<img src=x onerror=alert(1)> click here', [{ quote: "click here", cls: "a", title: "b" }]);
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
});

test("ignores quotes that are not in the text and overlapping marks", () => {
  const { html, found } = highlight("act fast today", [
    { quote: "act fast", cls: "a", title: "A" },
    { quote: "fast today", cls: "b", title: "B" },
    { quote: "missing words", cls: "c", title: "C" },
  ]);
  assert.equal(found.length, 1);
  assert.equal(html, '<mark class="a" title="A">act fast</mark> today');
});
