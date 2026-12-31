import type { Language } from "../data/translations";

/**
 * First-visit language by country. pipeline/build-vercel.ts turns this table into hosting routes that
 * send the language with the page as a cookie, so the first paint is already in the right language.
 * Everywhere else the site opens in English. A language the visitor picks always wins.
 */
export const COUNTRIES_BY_LANGUAGE: Partial<Record<Language, string[]>> = {
  bn: ["BD"],
  ur: ["PK", "IN"],
  ar: [
    "SA", "AE", "QA", "KW", "BH", "OM", "YE", "IQ", "SY", "JO", "LB", "PS",
    "EG", "LY", "TN", "DZ", "MA", "SD", "MR", "SO", "DJ", "KM",
  ],
};

export const LANGUAGE_COOKIE = "sf_default_lang";

const TIME_ZONES: Partial<Record<Language, string[]>> = {
  bn: ["Asia/Dhaka", "Asia/Dacca"],
  ur: ["Asia/Karachi", "Asia/Kolkata", "Asia/Calcutta"],
  ar: [
    "Asia/Riyadh", "Asia/Dubai", "Asia/Qatar", "Asia/Kuwait", "Asia/Bahrain", "Asia/Muscat", "Asia/Aden",
    "Asia/Baghdad", "Asia/Damascus", "Asia/Amman", "Asia/Beirut", "Asia/Gaza", "Asia/Hebron",
    "Africa/Cairo", "Africa/Tripoli", "Africa/Tunis", "Africa/Algiers", "Africa/Casablanca",
    "Africa/El_Aaiun", "Africa/Khartoum", "Africa/Nouakchott", "Africa/Mogadishu", "Africa/Djibouti",
    "Indian/Comoro",
  ],
};

/** The country cookie decides; without one (another country, or local development) the time zone does. */
export function pickDefaultLanguage(cookies: string, timeZone: string): Language {
  const sent = cookies.match(new RegExp(`(?:^|;\\s*)${LANGUAGE_COOKIE}=(bn|ur|ar)(?:;|$)`));
  if (sent) return sent[1] as Language;
  if (!timeZone) return "bn";
  for (const [language, zones] of Object.entries(TIME_ZONES)) {
    if (zones.includes(timeZone)) return language as Language;
  }
  return "en";
}

export function detectDefaultLanguage(): Language {
  try {
    return pickDefaultLanguage(document.cookie, Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "bn";
  }
}
