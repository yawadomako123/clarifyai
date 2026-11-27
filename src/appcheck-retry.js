// App Check tokens expire. In a tab left open for hours the automatic refresh can be
// throttled, so a request is rejected as "App Check token is invalid". This retries
// once with a freshly fetched token, and otherwise gives a message people can act on.

export const isAppCheckError = (err) => /app.?check/i.test(String(err?.message || err)) && /invalid|expired|token|401|403/i.test(String(err?.message || err));

export class VerifyError extends Error {
  constructor() {
    super("Clarity couldn't verify this browser. Please refresh the page and try again.");
    this.name = "VerifyError";
    this.verify = true;
  }
}

/**
 * Run `fn`; if it fails with an App Check error, call `refresh()` (force a new token) and run it once more.
 * @param {() => Promise<T>} fn
 * @param {() => Promise<unknown>} refresh
 * @returns {Promise<T>}
 */
export async function withAppCheckRetry(fn, refresh) {
  try {
    return await fn();
  } catch (err) {
    if (!isAppCheckError(err) || !refresh) throw err;
    try { await refresh(); } catch { throw new VerifyError(); }
    try {
      return await fn();
    } catch (err2) {
      throw isAppCheckError(err2) ? new VerifyError() : err2;
    }
  }
}
