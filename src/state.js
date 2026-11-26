// App-wide state shared between pages.
export const app = {
  device: "checking", // available | downloadable | downloading | unavailable | unsupported
};

export const LANGS = {
  English: "en", Spanish: "es", French: "fr", German: "de", Portuguese: "pt", Italian: "it", Dutch: "nl",
  "Chinese (Simplified)": "zh-CN", Japanese: "ja", Korean: "ko", Hindi: "hi", Arabic: "ar", Russian: "ru",
  Turkish: "tr", Vietnamese: "vi", Thai: "th", Indonesian: "id", Polish: "pl", Greek: "el", Swahili: "sw",
  Twi: "ak", Yoruba: "yo", Hausa: "ha", Zulu: "zu", Amharic: "am",
};
export const guessLang = () => {
  const code = (navigator.language || "en").slice(0, 2);
  return Object.keys(LANGS).find((k) => LANGS[k].startsWith(code)) || "English";
};
