// Firebase bootstrap: app, App Check (required), and Firebase AI Logic.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, CustomProvider, getToken } from "firebase/app-check";
import { getAI, GoogleAIBackend } from "firebase/ai";

// Note: always read env vars as `import.meta.env.VITE_X` (never via a copied
// object) so Vite replaces each one individually and unused values, like the
// debug token in a production build, are removed from the bundle.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.appId);

export const app = isConfigured ? initializeApp(firebaseConfig) : null;

// App Check.
// - Production: reCAPTCHA Enterprise (Google Cloud Fraud Defense).
// - Development (`npm run dev`): an App Check debug token. The SDK swaps in
//   the debug token before ever asking the provider, so no site key is needed.
//   Register the token in Firebase console > App Check > Apps > Manage debug tokens.
// - VITE_APPCHECK_DEBUG=true forces debug mode in a build (demo only; the token
//   then ships in the bundle and anyone can reuse it).
const DEBUG = import.meta.env.DEV || import.meta.env.VITE_APPCHECK_DEBUG === "true";
let appCheck = null;

if (app) {
  if (DEBUG) {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }
  const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (siteKey) {
    appCheck = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
  } else if (DEBUG) {
    appCheck = initializeAppCheck(app, {
      provider: new CustomProvider({ getToken: () => Promise.reject(new Error("No reCAPTCHA Enterprise site key configured")) }),
      isTokenAutoRefreshEnabled: true,
    });
  } else {
    console.warn("[Clarity] VITE_RECAPTCHA_ENTERPRISE_SITE_KEY is missing; App Check is not initialized and AI calls will be rejected.");
  }
}

export const ai = app ? getAI(app, { backend: new GoogleAIBackend() }) : null;

/** Fetch a fresh App Check token (used to recover when a token expired in a long-open tab). */
export async function refreshAppCheck(force = true) {
  if (!appCheck) throw new Error("App Check is not initialized");
  return getToken(appCheck, force);
}
export const isDebugBuild = DEBUG;

// Background tabs can miss the automatic refresh. When the tab comes back, make sure the token is current
// (this returns the cached token if it's still valid, so it's cheap).
if (appCheck && typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") getToken(appCheck, false).catch(() => {});
  });
}
