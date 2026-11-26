# Clarity: understand anything you receive, privately

**Live app:** https://clarity-ai-9b04c.web.app  (best in desktop Chrome; installable on Android and desktop)

Paste or snap any message, email, letter, bill or notice. Clarity tells you:

- **Is it safe?** A safe / be careful / likely scam verdict, with the reason.
- **What does it mean?** A plain-language summary, key points and a to-do list with deadlines.
- **How do I reply?** Three ready-to-send replies (Warm, Brief, Firm), optionally steered by what you want to say.
- **What does it say in my language?** Translation of text or photos of menus, signs and school notes, plus cultural context and pronunciation.

Then it **acts** on what it found:

- **Deadlines → calendar and reminders:** exact due dates go to Google Calendar, Outlook or an `.ics` file. You can also save them to an on-device deadline list with notification reminders the day before and on the day.
- **Send the reply:** WhatsApp, SMS, email or the system share sheet in one tap.
- **Report & warn:** for scams, report steps for your country (worked out from your time zone) and a ready-made "warn my family" message.
- **Read aloud:** explanations and translations are read out with on-device speech, which also works offline.

## Translator for travellers

A dedicated Translator page: type, dictate, or photograph a sign or menu (read on-device when possible). It gives a pronunciation guide for non-Latin scripts, read-aloud, a travel phrasebook (basics, getting around, food, shopping, emergency), recent translations kept on the device, cloud "local tips" for etiquette, and **Show** mode, which displays the translation full screen in large type to hold up to someone.

## Design

A shadcn-style design system written from scratch: light and dark themes (System, Light or Dark, saved per device, applied before first paint), Geist type, Lucide icons, a glass bento layout, an animated aurora background, pointer-following card spotlights, a shimmer primary button, an animated border on the composer, a counting risk gauge, sliding tab indicators and staggered reveals. All motion respects `prefers-reduced-motion`.

## The techy bits

- **Message X-ray (no AI, instant, on-device):** a link analyser that shows where every link *really* goes. It catches brand impersonation (`usps-redeliver-help.com`), typosquats (`paypa1.com`, `arnazon.com`), look-alike Unicode letters and punycode (`pаypal.com` with a Cyrillic "а"), the `brand.com@evil.site` decoy, bare IP hosts, shorteners, risky domain endings and open redirects. It also detects **invisible characters**: zero-width and bidirectional-override tricks are found and removed before any AI sees the text. Its findings are passed to Gemini as verified evidence, and a dangerous link can never be marked "safe".
- **Manipulation heatmap:** Gemini quotes the exact manipulative phrases (urgency, fear, fake authority, bait, secrecy, payment pressure, impersonation), and Clarity highlights them in the original message.
- **QR "quishing" scanner:** QR codes in photos are decoded on-device (jsQR, loaded only when needed), and the hidden link goes through the X-ray.
- **Installable app (PWA):** works offline, appears in the phone's **share sheet** (share a text or screenshot from any app straight into Clarity), and uses **Periodic Background Sync** to check deadlines and send notifications while Clarity is closed.
- **Ctrl+V a screenshot** straight into the page.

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
