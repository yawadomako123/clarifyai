# Demo guide: Gemini Nano check and the 3-minute video

## Part 1: Gemini Nano check (do this first, about 30 minutes)

1. Use desktop Chrome, updated to the latest version (`chrome://settings/help`).
2. Check you have about 22 GB free disk space, and a GPU with more than 4 GB memory or 16 GB RAM.
3. Open the app: https://clarity-ai-9b04c.web.app
4. Look at the pill in the top bar:
   - **On-device AI** (green): Nano is ready. Go to step 6.
   - **Enable on-device AI**: click it and leave the tab open while it downloads. Progress shows in the pill and at `chrome://on-device-internals`.
   - **Cloud mode**: open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, choose **Enabled**, relaunch, and try again. In DevTools (F12), `await LanguageModel.availability()` should print `available` or `downloadable`.
5. Settings (gear icon) shows the same status, with setup steps.
6. Check each feature shows the **On-device** badge, and note any that say **Cloud, masked**:

| Feature | How to test | Badge you got |
|---|---|---|
| Privacy scan | Clarify the Rent letter sample, then check the Privacy ledger | |
| Verdict | Clarify the Package text sample | |
| Reply | Reply tab, then Draft replies | |
| Translate | Translator: "Where is the train station?" into Spanish | |
| Ask | Ask tab: "What happens if I ignore it?" | |
| Read a photo | Photo button on Clarify, with a photo of a printed letter | |
| Offline | Turn off Wi-Fi, then clarify the Package text sample | |

7. Post the table as a comment on task 2 in the team plan.

## Part 2: Before recording

- [ ] Gemini Nano shows **On-device AI** (Part 1).
- [ ] Rate limits: upgrade the Firebase project to the **Blaze** plan for the day, or pace clicks (the free tier allows 5 requests a minute on the Go deeper model).
- [ ] In the Translator, download the **Japanese** offline pack.
- [ ] Build and load the extension (`npm run build:extension`, then Load unpacked from `extension/dist` at `chrome://extensions`).
- [ ] Check Live Shield works: open https://clarity-ai-9b04c.web.app/demo/inbox.html (banners appear), click "Verify my account now" (link blocked), and open https://clarity-ai-9b04c.web.app/demo/login.html and click the password box (page blocked).
- [ ] Use a clean Chrome profile: no other extensions, notifications muted, 100% zoom, dark theme.
- [ ] Record at 1920x1080. Have a phone ready for a 5-second share-sheet clip (optional).

Test messages (fictional):
- Netflix: `Your Netflix payment failed. Update your card at netflix-billing-help.top within 24h or your account will be closed.`
- Use the built-in samples for the rest: Package text, Rent letter, School note (Spanish).

## Part 3: The script (2 minutes 55 seconds)

| Time | On screen | Say |
|---|---|---|
| 0:00 | Clarity home, dark theme | "Every day we get messages we're not sure about. Clarity tells you if it's safe, what it means, how to reply and what's due, without your personal details leaving your device." |
| 0:12 | Click **Package text**, then **Clarify** | "A text says my package is on hold." |
| 0:18 | Risk gauge counts to 94; the **On-device** badge | "Likely a scam, and that ran on Gemini Nano on my laptop through Firebase AI Logic." |
| 0:28 | Scroll to **Message X-ray**: heatmap and the Dangerous link | "Before any AI, Clarity X-rays the message. The link pretends to be USPS but really opens usps-redeliver-help.com. It highlights the manipulation: urgency, fear, impersonation." |
| 0:45 | **Next steps**: report steps, **Warn family** | "It tells me what to do, with real reporting steps for my country, and a warning I can send my family." |
| 0:55 | Clarify the **Rent letter**. Open **Privacy Shield**, then "See exactly what the AI receives" | "This letter has my name, address and phone number. Clarity masks them on my device. This is exactly what the AI receives." |
| 1:10 | **Ask** tab: "Can they really raise my rent that much?" | "I can ask follow-up questions. The answer puts my details back in, only on my device." |
| 1:25 | **Go deeper** (Cloud, masked badge), then the **Privacy ledger** | "For harder questions, Clarity uses Gemini in the cloud, still on masked text only. The ledger proves every request and where it ran." |
| 1:38 | **School note**: Remind me, then Add to calendar | "It finds deadlines, sets reminders and adds them to my calendar." |
| 1:48 | **Translator**: Japanese, "Where is the train station?", then **Show** | "Travelling? Translate, hear it, and show it to someone in big text." |
| 2:00 | Turn **Wi-Fi off**. Offline banner. Type "where toilet" | "No signal? With the offline pack, Clarity still finds the right phrase, with pronunciation." |
| 2:12 | Still offline: Clarify the Package text | "And with Gemini Nano, the scam check works offline too." |
| 2:22 | Wi-Fi on. Open the **demo inbox**: red and green banners appear on their own | "And you don't even have to paste. Live Shield checks every email you open, on your device." |
| 2:32 | Click "Verify my account now" → **Stop: this link is a fake** | "It stops fake links before they open..." |
| 2:38 | Demo sign-in page, click the password box → full-screen block | "...and fake sign-in pages before you type your password." |
| 2:45 | Home screen, light theme switch, Install button | "Clarity: on-device when it can, cloud when it needs to, and your details never leave. Built with Firebase AI Logic." |
| 2:55 | End | |

Tips: record each row as a separate clip and cut them together. Add English captions before uploading to YouTube as **Public**, then put the link in `README.md` and the submission form.
