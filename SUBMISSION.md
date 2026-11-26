# Hackathon submission draft

**Live app:** https://clarity-ai-9b04c.web.app
**Repo:** https://github.com/yawadomako123/clarifyai

**Platform:** Web (Chrome), with Gemini Nano via Firebase AI Logic hybrid inference

## Description

**Clarity helps you understand anything you receive, privately.** Every day people get messages they aren't sure about: a "your package is on hold" text, a rent-increase letter, a medical statement, a school note in another language. Clarity gives you four answers in seconds:

1. **Is it safe?** Safe / be careful / likely scam, with the reason.
2. **What does it mean?** A plain-language summary and a to-do list with deadlines.
3. **How do I reply?** Three ready-to-send replies (Warm, Brief, Firm).
4. **What does it say in my language?** Translation of text or a photo, plus cultural context and pronunciation.

**How we use Firebase AI Logic.** All AI runs through Firebase AI Logic hybrid inference in the web SDK, with App Check enforced through reCAPTCHA Enterprise. In Clarity, hybrid is a privacy guarantee, not just a fallback:

- **ONLY_ON_DEVICE (Gemini Nano):** reads text from photos and runs a *Privacy Shield* scan that finds names, addresses, IDs and dates of birth. A regex layer catches card numbers, IBANs, phone numbers, emails and SSNs. Each detail is replaced with a placeholder like `[NAME_1]` on the device.
- **PREFER_ON_DEVICE:** the Understand, Reply and Translate features run on Gemini Nano when it's available and fall back to cloud Gemini otherwise. Either way, the model only ever sees masked text.
- **ONLY_IN_CLOUD:** "Go deeper" and "Cultural context" use a larger cloud Gemini model for detailed reasoning, also on masked text only.
- Structured output (`Schema` / `responseConstraint`) keeps the answers consistent on both the device and the cloud.
- Answers are un-masked locally, so you see your real details, but the cloud never does.
- Every result is labelled with `response.inferenceSource`, and a live **Privacy ledger** shows each request and where it ran. You can also see the exact masked payload.

**Value proposition.** Scams, confusing bills and language barriers hit the people least able to afford mistakes: elderly people, immigrants, students and busy parents. Clarity is the second opinion they can check every day, and it is private by design. It is fast and works for the basics without a connection, because the model runs on the device. When a hard question needs the cloud, your identity stays home.

## Demo video outline (under 3 minutes)

1. **0:00 Hook:** "You get a text: your package is on hold, pay $1.99. Is it real?"
2. **0:15** Paste the package text → **Likely a scam** with an `On-device` badge. Show the Privacy ledger.
3. **0:45** The rent letter → the shield masks the name, address, phone and email. Open "See exactly what the AI receives". Click **Go deeper** → cloud badge, and the answer shows the real name restored locally.
4. **1:30** Reply tab → "ask for a smaller increase" → three replies → Copy.
5. **1:55** Snap a photo of a Spanish school note → on-device reading → Translate → cultural context.
6. **2:30** Turn on airplane mode (Wi-Fi off) → paste the package text again → still works on the device.
7. **2:45** Close: "On-device when it can, cloud when it needs to, and your details never leave."
