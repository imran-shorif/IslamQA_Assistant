/** Fiqh topic keywords (URL slug / title words), shared by the collector and the evaluation labels. */
export const TOPICS: Record<string, string[]> = {
  chess: ["chess"],
  cards: ["playing-cards", "cards"],
  games: ["video-game", "games", "sports"],
  music: ["music", "musical-instrument", "nasheed"],
  fasting: ["fasting", "fast", "ramadan", "suhoor", "iftar"],
  prayer: ["prayer", "salah", "salat", "namaz"],
  qada: ["missed-prayer", "qada"],
  travel: ["traveller", "traveler", "qasr", "travel"],
  wudu: ["wudu", "ablution", "ghusl", "tayammum"],
  menstruation: ["menstruation", "menses", "haid", "period", "istihada"],
  zakat: ["zakat", "zakah", "sadaqa"],
  fitr: ["fitr", "fitrana"],
  interest: ["riba", "interest", "mortgage", "insurance"],
  trade: ["business", "trade", "stock", "shares", "crypto", "bitcoin", "loan"],
  tattoo: ["tattoo"],
  marriage: ["nikah", "marriage", "mahr", "wedding"],
  divorce: ["divorce", "talaq", "khula", "iddah"],
  hijab: ["hijab", "niqab", "awrah"],
  pictures: ["photography", "pictures", "images", "drawing", "photo"],
  food: ["halal-meat", "meat", "gelatin", "alcohol", "food", "slaughter"],
  smoking: ["smoking", "vape", "cigarette"],
  medicine: ["inhaler", "injection", "medicine", "vaccine", "surgery"],
  funeral: ["janazah", "funeral", "burial", "grave"],
  qurbani: ["qurbani", "udhiyah", "udhiya", "sacrifice"],
  hajj: ["hajj", "umrah", "ihram"],
  inheritance: ["inheritance", "will", "estate"],
  quran: ["quran", "recitation", "mushaf"],
  dua: ["dua", "istikhara", "dhikr"],
  tahajjud: ["tahajjud", "witr", "taraweeh", "nafl"],
  beard: ["beard", "hair", "shaving"],
  dress: ["gold", "silk", "clothing", "trousers"],
  animals: ["dog", "cat", "animal"],
  oaths: ["oath", "vow", "kaffarah", "kaffara"],
  mosque: ["masjid", "mosque", "jumuah", "jummah", "friday"],
  aqidah: ["aqeedah", "aqidah", "creed", "shirk", "tawheed", "taweez", "amulet", "astrology"],
  laylatulqadr:["laylatul-qadr", "night-of-power", "qadr"],
};

export const slugHas = (slug: string, k: string) => new RegExp(`(^|-)${k}(-|$)`).test(slug) || (k.includes("-") && slug.includes(k));

/** Topics whose keywords occur in a slug-like form of the text (lower-case words joined by "-") */
export function topicsOf(text: string): string[] {
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return Object.entries(TOPICS).filter(([, ks]) => ks.some((k) => slugHas(slug, k))).map(([t]) => t);
}
