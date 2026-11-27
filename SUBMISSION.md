# Hackathon submission draft

**Live app:** https://clarity-ai-9b04c.web.app
**Repo:** https://github.com/yawadomako123/clarifyai
**Demo video:** (YouTube link, to add)

**Platforms:** Web (Chrome) and a Chrome extension (Live Shield), both built from one codebase on Firebase AI Logic hybrid inference with Gemini Nano.

## Description

**Clarity helps you understand anything you receive, privately.** Every day people get messages they aren't sure about: a "your package is on hold" text, a rent-increase letter, a medical statement, a school note in another language. Paste, snap or share it, or right-click it on any web page, and Clarity answers:

1. **Is it safe?** A risk score and a verdict, backed by an on-device **Message X-ray** that shows where every link really goes and highlights the exact manipulative phrases.
2. **What does it mean?** A plain-language summary, key points, and follow-up questions you can ask.
3. **What do I do?** Deadlines turned into reminders and calendar events, ready-to-send replies, and verified scam-reporting steps for your country.
4. **What does it say in my language?** A translator for travellers, with pronunciation, a Show mode, and offline language packs.

**How we use Firebase AI Logic.** All AI runs through Firebase AI Logic hybrid inference, with App Check enforced through reCAPTCHA Enterprise (Fraud Defense) on the web. In Clarity, hybrid is a privacy guarantee, not just a fallback:

- **ONLY_ON_DEVICE (Gemini Nano):** reads photos and runs a Privacy Shield scan for names, addresses, IDs and dates of birth. Local rules catch cards, bank numbers, phones, emails and addresses. Each detail becomes a placeholder like `[NAME_1]` before any model that might run in the cloud sees the text.
- **PREFER_ON_DEVICE:** the verdict, replies, translation and follow-up questions run on Gemini Nano when available, and fall back to cloud Gemini on masked text only. Offline, they run on-device only.
- **ONLY_IN_CLOUD:** "Go deeper", local tips and building offline language packs use a larger cloud model, still on masked text or no personal data.
- Structured output (`Schema` / `responseConstraint`) gives the same JSON shape on-device and in the cloud.
- Answers are un-masked locally. Every result shows `response.inferenceSource`, and a live **Privacy ledger** shows each request, where it ran and exactly what it received.
- The deterministic X-ray (no AI) feeds the model verified evidence, including reassurance for genuine messages. In our evaluation all 17 test messages got the right verdict (12 genuine, 5 scams).

**Live Shield (Chrome extension).** Always-on protection that needs no pasting. It blocks fake sign-in pages before you type a password, stops fake links before they open, and puts a verdict banner above every email you open in Gmail or Outlook. Instant checks run in the page with no AI; email verdicts run on Gemini Nano through Firebase AI Logic in an offscreen extension page with `ONLY_ON_DEVICE`, so the pages you browse never leave your computer unless you opt in to masked cloud checks.

**Trust Index.** Live Shield and the X-ray know who's real: 8,169 organisations worldwide (3,285 banks, plus payments, mobile money, delivery, telecoms and more) from Wikidata, read with the Public Suffix List and checked against the 100,000 most-visited sites, plus the person's own banks and accounts. Measured: 99.4% of fake bank links caught, 99.88% of real sites not blocked, and 0.02% false alarms on 50,000 ordinary websites.

**Features.** Scam verdict with risk gauge, manipulation heatmap, link and QR "quishing" X-ray, invisible-character detection, Privacy Shield, follow-up questions, ready-to-send replies (WhatsApp, SMS, email), reminders and calendar events, verified reporting steps, read-aloud, a travel translator with offline packs, an offline mode with a run-when-online queue, an installable app with a share target and background reminders, light and dark themes, and a Chrome extension ("Clarify this").

**Value proposition.** Scams, confusing bills and language barriers hit the people least able to afford mistakes: older people, immigrants, students and busy parents. Clarity is the second opinion they can check every day, and it is private by design. It works on the device and offline where it can, and when a hard question needs the cloud, your identity stays home.

## Demo video

The timed script and recording checklist are in [docs/DEMO.md](docs/DEMO.md).
