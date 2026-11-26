// Travel phrasebook (English source) and the offline matcher that finds the
// closest phrase to whatever the traveller types.

export const PHRASES = {
  Basics: [
    "Hello", "Good morning", "Good evening", "Goodbye", "Please", "Thank you very much", "You're welcome",
    "Excuse me", "Sorry", "Yes", "No", "I don't understand", "Do you speak English?",
    "Could you speak more slowly, please?", "Could you write it down, please?", "What is your name?", "My name is",
  ],
  "Getting around": [
    "Where is the train station?", "Where is the bus stop?", "Where is the airport?", "Please take me to this address",
    "How much is a ticket?", "One ticket, please", "Is this the right bus for the city centre?", "When does the next train leave?",
    "Which platform?", "How far is it?", "Can I walk there?", "Please stop here", "Where can I get a taxi?",
  ],
  Directions: [
    "Where is the toilet?", "Turn left", "Turn right", "Go straight ahead", "Is it near here?", "Can you show me on the map?",
    "I'm lost", "Where is the entrance?", "Where is the exit?",
  ],
  Food: [
    "A table for two, please", "Can I see the menu?", "What do you recommend?", "I'm allergic to nuts", "I'm allergic to peanuts",
    "I'm allergic to shellfish", "I'm allergic to gluten", "I don't eat meat", "I'm vegetarian", "I'm vegan", "No sugar, please",
    "Not spicy, please", "A bottle of water, please", "Could we have the bill, please?", "It was delicious",
  ],
  Shopping: [
    "How much does this cost?", "Do you accept cards?", "Can I pay in cash?", "That's too expensive", "Can you give me a discount?",
    "I'm just looking, thanks", "Can I try this on?", "Do you have a bigger size?", "Do you have a smaller size?", "I'll take it",
  ],
  Hotel: [
    "I have a reservation", "Do you have a room for tonight?", "What time is check-out?", "Is breakfast included?",
    "What is the wifi password?", "The air conditioning doesn't work", "Can I leave my bags here?", "Can you call me a taxi?",
  ],
  Health: [
    "I need a doctor", "Where is the nearest pharmacy?", "Where is the hospital?", "I feel sick", "I have a headache",
    "I have a fever", "I'm diabetic", "I'm pregnant", "I take this medicine", "It hurts here",
  ],
  Emergency: [
    "Help!", "I need help", "Please call an ambulance", "Call the police", "Where is the police station?", "I've lost my passport",
    "My bag was stolen", "My phone was stolen", "I need to call my embassy", "There's been an accident", "Fire!",
  ],
};

export const ALL_PHRASES = Object.values(PHRASES).flat();

// ---------- Matching ----------
const STOP = new Set(["a", "an", "the", "please", "is", "are", "am", "to", "of", "for", "and", "can", "could", "you", "me", "i", "it", "this", "that", "do", "does", "would", "like", "want", "need", "some", "my", "your", "here", "there", "be", "s", "m", "ll", "t", "re"]);
// A few everyday synonyms so "bathroom" finds "toilet" and "cab" finds "taxi".
const SYN = { bathroom: "toilet", restroom: "toilet", loo: "toilet", wc: "toilet", washroom: "toilet", cab: "taxi", check: "bill", cheque: "bill",
  medic: "doctor", physician: "doctor", chemist: "pharmacy", drugstore: "pharmacy", cops: "police", price: "cost", much: "cost", nuts: "nuts",
  station: "station", hi: "hello", thanks: "thank", veggie: "vegetarian", hurt: "hurts", pain: "hurts", ill: "sick", stolen: "stolen", robbed: "stolen" };

const norm = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9\s']/g, " ").replace(/'/g, " ");
export const tokens = (s) => norm(s).split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => SYN[w] || w.replace(/(ing|ed|es|s)$/, (m, _, i, str) => (str.length > 4 ? "" : m)));

function similar(a, b) {
  if (a === b) return 1;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4)))) return 0.8;
  return 0;
}

/** Score 0..1: how well the typed text matches a phrase. */
export function score(typed, phrase) {
  const a = tokens(typed);
  const b = tokens(phrase);
  if (!a.length || !b.length) return norm(typed).trim() === norm(phrase).trim() ? 1 : 0;
  let hit = 0;
  for (const w of a) hit += Math.max(0, ...b.map((v) => similar(w, v)));
  let back = 0;
  for (const v of b) back += Math.max(0, ...a.map((w) => similar(w, v)));
  return (hit / a.length + back / b.length) / 2;
}

/** Best matching phrase in `list`, or null if nothing is close enough. */
export function bestMatch(typed, list = ALL_PHRASES, min = 0.5) {
  const t = norm(typed).replace(/\s+/g, " ").trim();
  if (!t) return null;
  let best = null;
  for (const p of list) {
    if (norm(p).replace(/\s+/g, " ").trim() === t) return { phrase: p, score: 1 };
    const s = score(typed, p);
    // Ties go to the phrase closest in length to what was typed ("I need help" over "Help!").
    const gap = Math.abs(p.length - typed.length);
    if (!best || s > best.score || (s === best.score && gap < best.gap)) best = { phrase: p, score: s, gap };
  }
  return best && best.score >= min ? { phrase: best.phrase, score: best.score } : null;
}

/** Key for the saved-translation cache. */
export const cacheKey = (target, text) => `${target}|${norm(text).replace(/\s+/g, " ").trim()}`;
