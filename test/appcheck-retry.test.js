import { test } from "node:test";
import assert from "node:assert/strict";
import { withAppCheckRetry, isAppCheckError, VerifyError } from "../src/appcheck-retry.js";

const appCheckErr = () => new Error("AI: Error fetching from https://example: [401 ] Firebase App Check token is invalid. (AI/fetch-error)");

test("recognises App Check rejections and nothing else", () => {
  assert.equal(isAppCheckError(appCheckErr()), true);
  assert.equal(isAppCheckError(new Error("[429] You exceeded your current quota")), false);
  assert.equal(isAppCheckError(new Error("Failed to fetch")), false);
});

test("refreshes the token once and succeeds", async () => {
  let calls = 0, refreshed = 0;
  const out = await withAppCheckRetry(async () => { calls++; if (calls === 1) throw appCheckErr(); return "ok"; }, async () => { refreshed++; });
  assert.equal(out, "ok");
  assert.equal(calls, 2);
  assert.equal(refreshed, 1);
});

test("gives a plain message when it still fails, and never loops", async () => {
  let calls = 0;
  await assert.rejects(withAppCheckRetry(async () => { calls++; throw appCheckErr(); }, async () => {}), (e) => e instanceof VerifyError && /refresh the page/.test(e.message));
  assert.equal(calls, 2);
});

test("other errors pass through untouched, without a refresh", async () => {
  let refreshed = 0;
  await assert.rejects(withAppCheckRetry(async () => { throw new Error("[429] quota"); }, async () => { refreshed++; }), /429/);
  assert.equal(refreshed, 0);
});

test("a failed refresh also gives the plain message", async () => {
  await assert.rejects(withAppCheckRetry(async () => { throw appCheckErr(); }, async () => { throw new Error("network"); }), VerifyError);
});
