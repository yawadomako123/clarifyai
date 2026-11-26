import { test } from "node:test";
import assert from "node:assert/strict";
import { bestMatch, cacheKey, ALL_PHRASES, PHRASES } from "../src/phrasebook.js";

const m = (t) => bestMatch(t)?.phrase;

test("finds the phrase from short, sloppy input", () => {
  assert.equal(m("where toilet"), "Where is the toilet?");
  assert.equal(m("where is the bathroom"), "Where is the toilet?");
  assert.equal(m("allergic peanuts"), "I'm allergic to peanuts");
  assert.equal(m("call police"), "Call the police");
  assert.equal(m("how much does it cost"), "How much does this cost?");
  assert.equal(m("get me a cab"), "Where can I get a taxi?");
  assert.equal(m("lost passport"), "I've lost my passport");
  assert.equal(m("THANK YOU!!"), "Thank you very much");
});

test("returns nothing for text that isn't in the phrasebook", () => {
  assert.equal(bestMatch("the quarterly revenue report is attached"), null);
  assert.equal(bestMatch(""), null);
});

test("exact phrases always match themselves", () => {
  for (const p of ALL_PHRASES) assert.equal(m(p), p, p);
});

test("phrasebook has 8 categories and no duplicates", () => {
  assert.equal(Object.keys(PHRASES).length, 8);
  assert.equal(new Set(ALL_PHRASES).size, ALL_PHRASES.length);
  assert.ok(ALL_PHRASES.length >= 80);
});

test("cache keys ignore case, punctuation and spacing", () => {
  assert.equal(cacheKey("Japanese", "Where is  the TOILET?"), cacheKey("Japanese", "where is the toilet"));
  assert.notEqual(cacheKey("Japanese", "hello"), cacheKey("Spanish", "hello"));
});
