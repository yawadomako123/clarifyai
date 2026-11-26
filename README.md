# Clarity: understand anything you receive, privately

Paste or snap any message, email, letter, bill or notice. Clarity tells you:

- **Is it safe?** A safe / be careful / likely scam verdict, with the reason.
- **What does it mean?** A plain-language summary, key points and a to-do list with deadlines.
- **How do I reply?** Three ready-to-send replies (Warm, Brief, Firm), optionally steered by what you want to say.
- **What does it say in my language?** Translation of text or photos of menus, signs and school notes, plus cultural context and pronunciation.

Clarity is built on **Firebase AI Logic hybrid inference**. It runs on **Gemini Nano in Chrome** when it can, and uses **Gemini in the cloud** when it needs to. Your personal details never leave the device.

## How the hybrid works

```
 raw text / photo
      │
      ▼
 ┌────────────────────────── on your device ───────────────────────────┐
 │ 1. Photo → text        ONLY_ON_DEVICE (Gemini Nano, multimodal)     │
 │                        cloud only after explicit consent            │
 │ 2. Privacy Shield      regex (cards, IBANs, phones, emails, SSNs…)  │
 │                        + ONLY_ON_DEVICE Gemini Nano scan for names, │
 │                        addresses, IDs, dates of birth               │
 │                        → replaced with [NAME_1], [ACCOUNT_1]…       │
 └─────────────────────────────────────────────────────────────────────┘
      │ masked text only
      ▼
 3. Understand / Reply / Translate   PREFER_ON_DEVICE  (Nano, or cloud fallback)
 4. Go deeper / Cultural context     ONLY_IN_CLOUD     (bigger Gemini model)
      │
      ▼
 5. Answers are un-masked locally: placeholders are swapped back to your real details
```

- Each result shows a badge for where it ran (`On-device` or `Cloud · masked`), taken from the SDK's `response.inferenceSource`.
- The **Privacy ledger** lists every AI request and where it ran.
- **"See exactly what the AI receives"** shows the masked payload.
- Photos are re-encoded in the browser before use, which removes EXIF and GPS metadata.

Where Firebase AI Logic is called in the code:

- [src/ai.js](src/ai.js): every model (`getGenerativeModel` with `InferenceMode`, `onDeviceParams`, `inCloudParams`, structured output via `Schema`, `initializeDeviceModel`, `inferenceSource`)
- [src/firebase.js](src/firebase.js): `getAI` with `GoogleAIBackend`, plus **App Check** with reCAPTCHA Enterprise (debug tokens for development)
- [src/shield.js](src/shield.js): local masking and un-masking

## Run it

### 1. Firebase project (about 5 minutes)

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com).
2. Go to **AI Services → AI Logic → Get started** and choose the **Gemini Developer API**.
3. Go to **Project settings → Your apps → Add app → Web**, then copy the config values.
4. **App Check** is required. For local development a debug token is enough (see step 2). For the deployed site:
   - Open [Google Cloud console → reCAPTCHA](https://console.cloud.google.com/security/recaptcha) for the **same project** (Google Cloud Fraud Defense). Enable the API if it asks.
   - Click **Create key** → **Web**. Add the domains `YOUR-PROJECT-ID.web.app` and `YOUR-PROJECT-ID.firebaseapp.com`. Don't add `localhost`, and don't turn on the checkbox challenge. Then create the key.
   - In Firebase, go to **Security → App Check → Apps**, open your web app, choose **reCAPTCHA Enterprise**, paste the site key and click **Save**.
   - On **App Check → APIs**, make sure **Firebase AI Logic** is **Enforced**.

### 2. Configure and run locally

```bash
npm install
cp .env.example .env     # fill in the values from step 1
npm run dev
```

Open the URL Vite prints, then open DevTools → Console. Copy the **App Check debug token** that the SDK logs. Register it under **App Check → Apps → ⋮ → Manage debug tokens**, then reload.

### 3. Turn on Gemini Nano in Chrome

1. Use desktop Chrome **139 or newer**.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and restart Chrome.
3. In Clarity, click **Enable on-device AI** in the header to download Gemini Nano. This can take a few minutes the first time.

Without Gemini Nano, Clarity still works: it uses the cloud on pattern-masked text.

### 4. Deploy to Firebase Hosting

```bash
npm install -g firebase-tools
firebase login
firebase use --add        # choose your project
npm run deploy
```

## Tests

```bash
npm test     # Privacy Shield: masking, no-leak checks on every sample, exact restore
```

`npm run deploy` runs the tests first and refuses to deploy if any fail.

## Security notes

- **Prompt injection:** every message is wrapped as untrusted `<content>`, and the models are told never to follow instructions inside it. A message that tries to instruct the AI is itself treated as a scam signal.
- **App Check debug token:** used only by `npm run dev`. Vite strips it from production builds, which use reCAPTCHA Enterprise instead. `.env` is gitignored.
- **No `innerHTML` with model output:** everything a model returns is HTML-escaped before rendering.

## Privacy notes

- Raw text and photos go only to the on-device model. The one exception is a photo you explicitly agree to send to the cloud, which happens only when on-device AI is unavailable.
- The pattern shield always runs, even without Gemini Nano.
- No storage, accounts or analytics. Nothing you paste is saved.
- Masking is a best-effort safety layer, not a guarantee. Check the "what the AI receives" panel before using **Go deeper** on very sensitive content.

## Tech

Vanilla JS + Vite, Firebase JS SDK v13 (`firebase/ai`, `firebase/app-check`), Firebase Hosting.

## License

[MIT](LICENSE)
