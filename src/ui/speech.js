// Read aloud (on-device speech synthesis) and dictation (browser speech recognition).
import { toast } from "../notify.js";

let speakingBtn = null;

/** Toggle reading `text` aloud. The button gets .is-on while speaking. */
export function speak(text, lang, btn) {
  if (!("speechSynthesis" in self)) { toast("Read-aloud isn't supported in this browser.", { type: "error" }); return; }
  const wasThis = speakingBtn === btn;
  speechSynthesis.cancel();
  speakingBtn?.classList.remove("is-on");
  speakingBtn = null;
  if (wasThis) return; // second click stops
  const u = new SpeechSynthesisUtterance(String(text || ""));
  u.lang = lang;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  if (voice) u.voice = voice;
  else if (!lang.startsWith("en")) toast("No voice for this language is installed, so the default voice is used.", { type: "info" });
  u.rate = 0.95;
  u.onend = u.onerror = () => { btn?.classList.remove("is-on"); if (speakingBtn === btn) speakingBtn = null; };
  btn?.classList.add("is-on");
  speakingBtn = btn;
  speechSynthesis.speak(u);
}

const Recognition = self.SpeechRecognition || self.webkitSpeechRecognition;
export const canDictate = Boolean(Recognition);

/** Start dictation. Returns a stop() function. */
export function dictate(lang, { onText, onEnd }) {
  const rec = new Recognition();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => onText([...e.results].map((r) => r[0].transcript).join(" "), e.results[e.results.length - 1].isFinal);
  rec.onerror = (e) => {
    if (e.error === "not-allowed") toast("Microphone access is blocked. Allow it from the address bar.", { type: "warn" });
    else if (e.error !== "aborted" && e.error !== "no-speech") toast("Couldn't hear that. Please try again.", { type: "warn" });
  };
  rec.onend = () => onEnd?.();
  rec.start();
  return () => rec.stop();
}
