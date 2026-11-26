// Offline translation: language packs (the phrasebook pre-translated while online)
// and every translation you've made, saved on this device only.
import { bestMatch, cacheKey } from "./phrasebook.js";

const db = () => self.clarityDB;
const safe = async (fn, fallback) => { try { return await fn(); } catch { return fallback; } };

export const getPack = (lang) => safe(() => db().get("packs", lang), null);
export const listPacks = () => safe(async () => ((await db().all("packs")) || []).sort((a, b) => a.lang.localeCompare(b.lang)), []);
export const removePack = (lang) => safe(() => db().del("packs", lang));
export async function savePack(lang, items) {
  const pack = { lang, at: Date.now(), items };
  await db().set("packs", lang, pack);
  return pack;
}

export const rememberTranslation = (target, text, r) =>
  safe(() => db().set("tcache", cacheKey(target, text), { text, translation: r.translation, pronunciation: r.pronunciation || "", target, at: Date.now() }));
const saved = (target, text) => safe(() => db().get("tcache", cacheKey(target, text)), null);

/**
 * Translate with no internet and no AI: a translation you've made before, else the
 * closest phrase in the language pack.
 * @returns {{kind:'saved'|'pack'|'nopack'|'nomatch', translation?, pronunciation?, phrase?, exact?}}
 */
export async function offlineTranslate(text, target) {
  const hit = await saved(target, text);
  if (hit) return { kind: "saved", translation: hit.translation, pronunciation: hit.pronunciation };
  const pack = await getPack(target);
  if (!pack) return { kind: "nopack" };
  const m = bestMatch(text, pack.items.map((i) => i.en));
  if (!m) return { kind: "nomatch" };
  const it = pack.items.find((i) => i.en === m.phrase);
  const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return { kind: "pack", phrase: m.phrase, exact: plain(text) === plain(m.phrase), translation: it.t, pronunciation: it.say };
}
