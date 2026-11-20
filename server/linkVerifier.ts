import { APPROVED_DOMAINS, getPortalsForSelection } from "./madhhabPortals";
import {
  HANAFI_ISLAMQA_DATABASE,
  findTopicalHanafiFatwas,
} from "./hanafiFatwaArchive";

export interface VerifiedSource {
  title: string;
  url: string;
  questionNo?: string;
  verified: boolean;
  fromGrounding?: boolean;
  priority?: number;
}

export interface RawCandidateSource {
  title?: string;
  url: string;
  questionNo?: string;
  fromGrounding?: boolean;
}

// In-memory cache of live HTTP verification results
interface CacheEntry {
  valid: boolean;
  canonicalUrl?: string;
  title?: string;
  questionNo?: string;
  isGenericHomepage?: boolean;
  checkedAt: number;
}

const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const verificationCache = new Map<string, CacheEntry>();

export function convertBengaliDigitsToEnglish(str: string): string {
  const bnToEnMap: Record<string, string> = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
  };
  return str.replace(/[০-৯]/g, (digit) => bnToEnMap[digit] || digit);
}

export function convertEnglishDigitsToBengali(str: string): string {
  const enToBnMap: Record<string, string> = {
    "0": "০", "1": "১", "2": "২", "3": "৩", "4": "৪",
    "5": "৫", "6": "৬", "7": "৭", "8": "৮", "9": "৯",
  };
  return str.replace(/[0-9]/g, (digit) => enToBnMap[digit] || digit);
}

export function cleanRawUrl(url: string): string {
  if (!url) return "";
  return url
    .trim()
    .replace(/[.,;:!?)\]}>'"]+$/, "")
    .replace(/&amp;/g, "&");
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;|&ndash;|&mdash;/g, "-")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function isDomainApproved(url: string): boolean {
  const host = getHostname(url);
  if (!host) return false;
  return APPROVED_DOMAINS.some((d) => {
    const cleanDomain = d.toLowerCase().replace(/^www\./, "");
    return host === cleanDomain || host.endsWith("." + cleanDomain);
  });
}

/**
 * Checks whether a URL belongs to the authorized domains for the user's selected madhhab(s).
 * Prevents unrelated schools/portals from leaking into school-specific answers.
 */
export function isUrlAllowedForSelection(url: string, selectedSources: string[]): boolean {
  if (!isDomainApproved(url)) return false;
  if (!selectedSources || selectedSources.length === 0 || selectedSources.includes("all")) {
    return true;
  }

  const host = getHostname(url);
  const lowerUrl = url.toLowerCase();

  // Enforce islamqa.org madhhab path alignment if a specific Sunni school is chosen
  if (host === "islamqa.org") {
    const isHanafiPath = lowerUrl.includes("/hanafi/");
    const isShafiiPath = lowerUrl.includes("/shafii/");
    const isMalikiPath = lowerUrl.includes("/maliki/");
    const isHanbaliPath = lowerUrl.includes("/hanbali/");
    if (isHanafiPath && !selectedSources.includes("hanafi")) return false;
    if (isShafiiPath && !selectedSources.includes("shafeyi")) return false;
    if (isMalikiPath && !selectedSources.includes("maliki")) return false;
    if (isHanbaliPath && !selectedSources.includes("hanbali")) return false;
  }

  const allowedPortals = getPortalsForSelection(selectedSources);
  const allowedDomains = new Set(
    allowedPortals.map((p) => p.domain.toLowerCase().replace(/^www\./, ""))
  );

  for (const dom of allowedDomains) {
    if (host === dom || host.endsWith("." + dom)) {
      return true;
    }
  }
  return false;
}

/**
 * Detects generic portal homepages, language roots, search pages, or bare category index pages.
 * We never want to cite a bare homepage as if it were a specific fatwa article.
 */
export function isGenericOrHomepageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

    if (!path || path === "" || /^\/(en|bn|ar|ur|home|index\.html|index\.php|darulifta|fatwa|fatwas|answers|about|about-maliki-fiqh)$/.test(path)) {
      return true;
    }
    if (host === "islamqa.org" && /^\/category\/(hanafi|shafii|maliki|hanbali)$/.test(path)) {
      return true;
    }
    if (host === "islamqa.info" && !/\/answers\/\d+/.test(path)) {
      return true;
    }
    if (host === "aliftaa.jo" && parsed.search.includes("ArticleId=5949")) {
      return true;
    }
    if (host === "hmml.org" && path === "/stories/zaydi-manuscripts") {
      return true;
    }
    if (path.includes("/search") || parsed.search.includes("?s=")) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function getApprovedPortalInfo(url: string, lang: string = "bn"): { name: string; domain: string } | null {
  if (!url || typeof url !== "string") return null;
  const lower = url.toLowerCase();

  if (lower.includes("islamqa.org/hanafi/")) {
    const match = HANAFI_ISLAMQA_DATABASE.find(
      (h) => lower.includes(h.url.toLowerCase()) || lower.includes(h.slug)
    );
    if (match) {
      return {
        name: lang === "en" ? `${match.titleEn} (IslamQA.org)` : `${match.titleBn} (ইসলামকিউএ হানাফী)`,
        domain: "islamqa.org",
      };
    }
    return { name: lang === "en" ? "IslamQA.org (Hanafi Fatwa)" : "ইসলামকিউএ ডট ওআরজি (হানাফী ফতোয়া)", domain: "islamqa.org" };
  }

  if (lower.includes("darulifta-deoband.com")) {
    return { name: lang === "en" ? "Darul Uloom Deoband (Darul Ifta)" : "দারুল উলূম দেওবন্দ দারুল ইফতা", domain: "darulifta-deoband.com" };
  }
  if (lower.includes("hanafifiqh.net")) {
    return { name: lang === "en" ? "Hanafi Fiqh BD" : "হানাফী ফিকহ বিডি", domain: "hanafifiqh.net" };
  }
  if (lower.includes("banuri.edu.pk")) {
    return { name: lang === "en" ? "Darul Uloom Banuri Town (Darul Ifta)" : "জামিয়া বিন্নুরী টাউন দারুল ইফতা", domain: "banuri.edu.pk" };
  }
  if (lower.includes("iqa.info")) {
    return { name: lang === "en" ? "IQA - Islamic Q&A (Sheikh Ahmadullah)" : "আইকিউএ (শায়খ আহমাদুল্লাহ)", domain: "iqa.info" };
  }
  if (lower.includes("islamqa.org/shafii") || lower.includes("islamqa.org/category/shafii")) {
    return { name: lang === "en" ? "IslamQA.org (Shafi'i)" : "ইসলামকিউএ ডট ওআরজি (শাফেয়ী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org/maliki") || lower.includes("islamqa.org/category/maliki")) {
    return { name: lang === "en" ? "IslamQA.org (Maliki)" : "ইসলামকিউএ ডট ওআরজি (মালিকী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org/hanbali") || lower.includes("islamqa.org/category/hanbali")) {
    return { name: lang === "en" ? "IslamQA.org (Hanbali)" : "ইসলামকিউএ ডট ওআরজি (হাম্বলী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org")) {
    return { name: lang === "en" ? "IslamQA.org" : "ইসলামকিউএ ডট ওআরজি", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.info")) {
    return { name: lang === "en" ? "IslamQA.info" : "ইসলামকিউএ (IslamQA.info)", domain: "islamqa.info" };
  }
  if (lower.includes("aliftaa.jo")) {
    return { name: lang === "en" ? "General Department of Iftaa (Jordan)" : "জর্ডান রাষ্ট্রীয় দারুল ইফতা", domain: "aliftaa.jo" };
  }
  if (lower.includes("shafifiqh.org")) {
    return { name: lang === "en" ? "ShafiiFiqh.org" : "শাফেয়ী ফিকহ ডট ওআরজি", domain: "shafifiqh.org" };
  }
  if (lower.includes("binbayyah.net")) {
    return { name: lang === "en" ? "BinBayyah.net" : "শায়খ আব্দুল্লাহ বিন বাইয়াহ পোর্টাল", domain: "binbayyah.net" };
  }
  if (lower.includes("malikifiqhqa.com")) {
    return { name: lang === "en" ? "Maliki Fiqh Q&A" : "মালিকী ফিকহ কিউএ", domain: "malikifiqhqa.com" };
  }
  if (lower.includes("malikimadhab.org")) {
    return { name: lang === "en" ? "Maliki Madhab Portal" : "মালিকী মাযহাব পোর্টাল", domain: "malikimadhab.org" };
  }
  if (lower.includes("alifta.gov.sa")) {
    return { name: lang === "en" ? "Saudi General Presidency of Ifta" : "সৌদি আরবের রাষ্ট্রীয় ফতোয়া বোর্ড", domain: "alifta.gov.sa" };
  }
  if (lower.includes("awqaf.gov.kw")) {
    return { name: lang === "en" ? "Kuwait Ministry of Awqaf" : "কুয়েত আওকাফ মন্ত্রণালয়", domain: "awqaf.gov.kw" };
  }
  if (lower.includes("hanbalifiqhqa.com")) {
    return { name: lang === "en" ? "Hanbali Fiqh Q&A" : "হাম্বলী ফিকহ কিউএ", domain: "hanbalifiqhqa.com" };
  }
  if (lower.includes("dar-alifta.org")) {
    return { name: lang === "en" ? "Egypt's Dar Al-Ifta (Al-Azhar)" : "মিসর দারুল ইফতা (আল-আজহার)", domain: "dar-alifta.org" };
  }
  if (lower.includes("islamweb.net")) {
    return { name: lang === "en" ? "Islamweb.net Fatwa Center" : "ইসলামওয়েব ফতোয়া কেন্দ্র", domain: "islamweb.net" };
  }
  if (lower.includes("al-islam.org")) {
    return { name: lang === "en" ? "Al-Islam.org" : "আল-ইসলাম ডিজিটাল লাইব্রেরি", domain: "al-islam.org" };
  }
  if (lower.includes("alorwahalwuthqa.com")) {
    return { name: lang === "en" ? "Al-Urwah al-Wuthqa al-Zaydiyyah" : "আল-উরওয়াহ আল-উসকা আয-যায়দিইয়্যাহ", domain: "alorwahalwuthqa.com" };
  }

  for (const dom of APPROVED_DOMAINS) {
    if (lower.includes(dom)) {
      return { name: dom, domain: dom };
    }
  }
  return null;
}

// Pre-seeded verified live fatwas on islamqa.info (English canonical URLs; non-English locales verified on demand!)
export const KNOWN_VERIFIED: Record<string, { title: string; url: string; titleBn: string }> = {
  "37761": {
    title: "Cannot Fast Due to Illness: What to Do?",
    titleBn: "অসুস্থতার কারণে রোজা রাখতে না পারলে করণীয় কী?",
    url: "https://islamqa.info/en/answers/37761",
  },
  "2299": {
    title: "Taking Medication While Fasting",
    titleBn: "রোজা অবস্থায় ওষুধ ও চিকিৎসা গ্রহণ সংক্রান্ত বিধান",
    url: "https://islamqa.info/en/answers/2299",
  },
  "38023": {
    title: "What Breaks Your Fast: The Seven Things That Invalidate the Fast",
    titleBn: "রোজা ভঙ্গের মৌলিক কারণ ও শর্তাবলী",
    url: "https://islamqa.info/en/answers/38023",
  },
  "12488": {
    title: "Can You Break Your Fast If You Feel Sick?",
    titleBn: "অসুস্থ বোধ করলে রোজা ভঙ্গ করা যাবে কি?",
    url: "https://islamqa.info/en/answers/12488",
  },
  "1312": {
    title: "Does Brushing Teeth Break the Fast?",
    titleBn: "রোজা রেখে টুথপেস্ট দিয়ে দাঁত ব্রাশ করার বিধান",
    url: "https://islamqa.info/en/answers/1312",
  },
  "108014": {
    title: "Can You Use Miswak While Fasting?",
    titleBn: "রোজা অবস্থায় মেসওয়াক ব্যবহারের শারঈ বিধান",
    url: "https://islamqa.info/en/answers/108014",
  },
  "37745": {
    title: "Does Swallowing Saliva after Using Siwak Break Your Fast?",
    titleBn: "মেসওয়াক করার পর থুতু গিলে ফেললে রোজা নষ্ট হয় কি?",
    url: "https://islamqa.info/en/answers/37745",
  },
  "37650": {
    title: "Using a puffer for asthma does not invalidate the fast",
    titleBn: "হাঁপানি বা শ্বাসকষ্টে ইনহেলার ব্যবহারে রোজা ভাঙে না",
    url: "https://islamqa.info/en/answers/37650",
  },
  "82857": {
    title: "Eye and Ear Drops while Fasting",
    titleBn: "রোজা অবস্থায় চোখ বা কানের ড্রপ ব্যবহারের বিধান",
    url: "https://islamqa.info/en/answers/82857",
  },
  "37937": {
    title: "Cupping (Hijama) and Fasting",
    titleBn: "রোজা অবস্থায় হিজামা বা রক্তদান করার শারঈ বিধান",
    url: "https://islamqa.info/en/answers/37937",
  },
  "20882": {
    title: "How should missed prayers be made up?",
    titleBn: "ঘুম বা ভুলে ছুটে যাওয়া নামাজ কাজা করার সঠিক নিয়ম",
    url: "https://islamqa.info/en/answers/20882",
  },
  "111252": {
    title: "Ruling on one who oversleeps and misses Fajr prayer",
    titleBn: "ঘুমের কারণে ফজরের নামাজ ছুটে গেলে করণীয়",
    url: "https://islamqa.info/en/answers/111252",
  },
  "21869": {
    title: "How to pray on an airplane and in vehicles",
    titleBn: "চলন্ত বিমান বা যানবাহনে সালাত আদায়ের বিধান",
    url: "https://islamqa.info/en/answers/21869",
  },
  "49885": {
    title: "Is Combining Prayers when Travelling Permissible?",
    titleBn: "সফরকালে কসর ও দুই নামাজ একত্রে পড়ার বিধান",
    url: "https://islamqa.info/en/answers/49885",
  },
  "62839": {
    title: "Remedy for Whispers from Shaytan (Waswas) Regarding Wudhu",
    titleBn: "অজু ভেঙেছে কি না সে বিষয়ে মনের সন্দেহ ও ওয়াসওয়াসার প্রতিকার",
    url: "https://islamqa.info/en/answers/62839",
  },
  "36889": {
    title: "Does Sleeping Break Wudu?",
    titleBn: "ঘুমালে কি অজু ভেঙে যায়?",
    url: "https://islamqa.info/en/answers/36889",
  },
  "9940": {
    title: "What Are the Times of the Five Daily Prayers?",
    titleBn: "পাঁচ ওয়াক্ত ফরজ নামাজের সঠিক সময়সীমা",
    url: "https://islamqa.info/en/answers/9940",
  },
  "112445": {
    title: "Is Buying Shares Halal? Ruling on Stock Market",
    titleBn: "শেয়ার বাজার, স্টক ট্রেডিং ও বাণিজ্যিক বিনিয়োগের শারঈ বিধান",
    url: "https://islamqa.info/en/answers/112445",
  },
  "98124": {
    title: "Tawarruq and Financing Rulings",
    titleBn: "ইসলামী ফাইন্যান্সিং, ব্যাংক ঋণ ও তাওয়াররুক সংক্রান্ত বিধান",
    url: "https://islamqa.info/en/answers/98124",
  },
  "22339": {
    title: "Riba in Islam: Prohibitions and Conditions",
    titleBn: "ইসলামে সুদের নিষেধাজ্ঞা ও বিধান",
    url: "https://islamqa.info/en/answers/22339",
  },
  "72915": {
    title: "Ruling on Drawing Animate Beings & Faces",
    titleBn: "প্রাণীর ছবি, ডিজিটাল ড্রয়িং ও মুখমণ্ডল আঁকার ব্যাপারে শরীয়তের বিধান",
    url: "https://islamqa.info/en/answers/72915",
  },
  "2127": {
    title: "Conditions of Valid Islamic Marriage (Nikah)",
    titleBn: "বিশুদ্ধ ইসলামী বিবাহের শর্তাবলী",
    url: "https://islamqa.info/en/answers/2127",
  },
  "42384": {
    title: "Sadaqah Jariyah for the Deceased",
    titleBn: "মৃত ব্যক্তির জন্য সদকায়ে জারিয়া ও সাওয়াব পৌঁছানো",
    url: "https://islamqa.info/en/answers/42384",
  },
  "10034": {
    title: "Ruling on Hijab and Covering the Face",
    titleBn: "মুসলিম নারীর হিজাব ও পর্দা সংক্রান্ত বিধান",
    url: "https://islamqa.info/en/answers/10034",
  },
  "27143": {
    title: "Ruling on Tattoos in Islam",
    titleBn: "শরীরে ট্যাটু বা উল্কি আঁকার শারঈ বিধান",
    url: "https://islamqa.info/en/answers/27143",
  },
  "8827": {
    title: "Ruling on Music and Musical Instruments",
    titleBn: "ইসলামে গান-বাজনা ও বাদ্যযন্ত্রের বিধান",
    url: "https://islamqa.info/en/answers/8827",
  },
  "1859": {
    title: "Zakat Calculation and Eligibility",
    titleBn: "যাকাত হিসাব ও বণ্টনের শারঈ বিধান",
    url: "https://islamqa.info/en/answers/1859",
  },
  "10590": {
    title: "Ruling on Meat Slaughtered by People of the Book",
    titleBn: "আহলে কিতাবদের জবেহকৃত মাংস ভক্ষণের শারঈ বিধান",
    url: "https://islamqa.info/en/answers/10590",
  },
};

// Pre-seed ONLY verified English URLs for KNOWN_VERIFIED and verified Hanafi archive URLs
// (Other locales like /bn/, /ar/, /ur/ are live-checked so we never emit a 404 translation URL!)
for (const [id, data] of Object.entries(KNOWN_VERIFIED)) {
  verificationCache.set(data.url, {
    valid: true,
    canonicalUrl: data.url,
    title: data.title,
    questionNo: id,
    checkedAt: Number.MAX_SAFE_INTEGER,
  });
}

for (const h of HANAFI_ISLAMQA_DATABASE) {
  verificationCache.set(h.url, {
    valid: true,
    canonicalUrl: h.url,
    title: h.titleEn,
    questionNo: h.id,
    checkedAt: Number.MAX_SAFE_INTEGER,
  });
}

function getCached(key: string): CacheEntry | null {
  const entry = verificationCache.get(key);
  if (!entry) return null;
  if (entry.checkedAt !== Number.MAX_SAFE_INTEGER && Date.now() - entry.checkedAt > CACHE_TTL_MS) {
    verificationCache.delete(key);
    return null;
  }
  return entry;
}

function isSoft404Html(title: string, bodySnippet: string): boolean {
  const combinedTitle = (title || "").toLowerCase();
  if (
    /\b404\b/.test(combinedTitle) ||
    combinedTitle.includes("page not found") ||
    combinedTitle.includes("not found") ||
    combinedTitle.includes("nothing found") ||
    combinedTitle.includes("page doesn't exist") ||
    combinedTitle.includes("error 404") ||
    combinedTitle.includes("পৃষ্ঠাটি পাওয়া যায়নি") ||
    combinedTitle.includes("পৃষ্ঠাটি পাওয়া যায়নি") ||
    combinedTitle.includes("الصفحة غير موجودة") ||
    combinedTitle.includes("غير موجود") ||
    combinedTitle.includes("صفحہ موجود نہیں")
  ) {
    return true;
  }

  // Check primary H1/heading for soft 404
  const h1Match = bodySnippet.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match) {
    const h1Text = h1Match[1].replace(/<[^>]+>/g, "").toLowerCase().trim();
    if (
      h1Text === "404" ||
      h1Text.includes("404") ||
      h1Text.includes("page not found") ||
      h1Text.includes("nothing found") ||
      h1Text.includes("not found")
    ) {
      return true;
    }
  }
  return false;
}

function extractCleanTitle(html: string, url: string): string | undefined {
  // Prefer og:title or <title>
  const ogMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const raw = (ogMatch && ogMatch[1]) || (titleTagMatch && titleTagMatch[1]) || "";
  if (!raw) return undefined;

  const cleaned = decodeHtmlEntities(raw)
    .replace(/\s*[-|–—]\s*(Islam-QA|Islam Question & Answer|IslamQA\.org|IslamQA|Islamweb|ইসলাম জিজ্ঞাসা ও জবাব).*$/i, "")
    .trim();

  if (!cleaned || cleaned.toLowerCase() === "just a moment..." || cleaned.toLowerCase().includes("attention required")) {
    return undefined;
  }
  return cleaned;
}

function extractQuestionNoFromUrl(url: string): string | undefined {
  const infoMatch = url.match(/islamqa\.info\/(?:[a-z]{2}\/)?answers\/(\d+)/i);
  if (infoMatch) return infoMatch[1];
  const orgMatch = url.match(/islamqa\.org\/(?:hanafi|shafii|maliki|hanbali)\/[^/]+\/(\d+)\//i);
  if (orgMatch) return orgMatch[1];
  return undefined;
}

/**
 * Fetches a URL live (following redirects, including Vertex AI Search grounding redirects),
 * checks HTTP status, detects soft-404s and dead-link homepage redirects, and extracts real title.
 */
async function fetchAndInspectUrl(
  targetUrl: string,
  options: { fromGrounding?: boolean; timeoutMs?: number } = {}
): Promise<{
  ok: boolean;
  finalUrl: string;
  title?: string;
  status?: number;
}> {
  const timeoutMs = options.timeoutMs ?? 5000;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,bn;q=0.8,ar;q=0.7",
      },
    });

    const finalUrl = res.url || targetUrl;
    const status = res.status;

    // Read up to ~64KB of HTML to inspect title & soft-404 without downloading huge bodies
    let htmlChunk = "";
    try {
      const reader = res.body?.getReader();
      if (reader) {
        const decoder = new TextDecoder("utf-8", { fatal: false });
        let bytes = 0;
        while (bytes < 65536) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          htmlChunk += decoder.decode(value, { stream: true });
          bytes += value.byteLength;
        }
        reader.cancel().catch(() => {});
      }
    } catch {
      // Ignore body read abort
    } finally {
      clearTimeout(timer);
    }

    // Handle Cloudflare bot-challenge 403 ONLY when URL came from real Google Search Grounding
    const isCloudflareChallenge =
      status === 403 &&
      (res.headers.get("cf-mitigated") === "challenge" ||
        htmlChunk.includes("Just a moment...") ||
        htmlChunk.includes("cf-browser-verification") ||
        htmlChunk.includes("challenge-platform"));

    if (isCloudflareChallenge) {
      if (options.fromGrounding && isDomainApproved(finalUrl) && !isGenericOrHomepageUrl(finalUrl)) {
        return { ok: true, finalUrl, status };
      }
      // Never blindly trust an LLM-invented URL that gets blocked by Cloudflare!
      return { ok: false, finalUrl, status };
    }

    if (status < 200 || status >= 300) {
      return { ok: false, finalUrl, status };
    }

    const rawTitleMatch = htmlChunk.match(/<title[^>]*>([^<]+)<\/title>/i);
    const rawTitle = rawTitleMatch ? decodeHtmlEntities(rawTitleMatch[1]) : "";

    if (isSoft404Html(rawTitle, htmlChunk)) {
      return { ok: false, finalUrl, status };
    }

    // Check if an article URL silently redirected to a homepage/root page (dead link redirect!)
    const originalWasSpecific =
      !targetUrl.includes("vertexaisearch.cloud.google.com") && !isGenericOrHomepageUrl(targetUrl);
    if (originalWasSpecific && isGenericOrHomepageUrl(finalUrl)) {
      return { ok: false, finalUrl, status };
    }

    const title = extractCleanTitle(htmlChunk, finalUrl);
    return { ok: true, finalUrl, title, status };
  } catch {
    return { ok: false, finalUrl: targetUrl };
  }
}

/**
 * Resolves Google Search Grounding redirect URLs (vertexaisearch.cloud.google.com/grounding-api-redirect/...)
 * in parallel, verifies they return real live non-404 pages on approved domains for the user's selected school,
 * and returns verified live sources.
 */
export async function resolveGroundingChunks(
  rawChunks: any[],
  selectedSources: string[],
  preferredLang: "bn" | "en" | "ar" | "ur" = "bn"
): Promise<VerifiedSource[]> {
  if (!Array.isArray(rawChunks) || rawChunks.length === 0) return [];

  // Cap concurrent grounding resolutions to avoid latency spikes
  const webChunks = rawChunks
    .filter((c) => c?.web?.uri && typeof c.web.uri === "string")
    .slice(0, 10);

  const resolvedResults = await Promise.allSettled(
    webChunks.map(async (chunk): Promise<VerifiedSource | null> => {
      const uri = cleanRawUrl(chunk.web.uri);
      const chunkTitle = typeof chunk.web.title === "string" ? chunk.web.title.trim() : "";

      const inspected = await fetchAndInspectUrl(uri, { fromGrounding: true, timeoutMs: 5000 });
      if (!inspected.ok) return null;

      const finalUrl = cleanRawUrl(inspected.finalUrl);
      if (!finalUrl || finalUrl.includes("vertexaisearch.cloud.google.com")) return null;

      // Must belong to an approved domain for the user's selected school(s)
      if (!isUrlAllowedForSelection(finalUrl, selectedSources)) return null;

      // Skip bare homepages or category index pages — we want exact fatwa/article pages
      if (isGenericOrHomepageUrl(finalUrl)) return null;

      const qNo = extractQuestionNoFromUrl(finalUrl);
      const portalInfo = getApprovedPortalInfo(finalUrl, preferredLang);

      // Prefer the live HTML title, then grounding chunk title (if it's not just a domain name), then portal label
      let title = inspected.title;
      if (!title && chunkTitle && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(chunkTitle)) {
        title = chunkTitle;
      }
      if (!title) {
        title = qNo
          ? `Fatwa #${qNo}`
          : portalInfo?.name || getHostname(finalUrl);
      }

      // Priority boost for primary school archive
      let priority = 50;
      const lower = finalUrl.toLowerCase();
      if (selectedSources.includes("hanafi") && lower.includes("islamqa.org/hanafi/")) {
        priority = 100;
      } else if (
        (selectedSources.includes("hanbali") || selectedSources.includes("salafi")) &&
        lower.includes("islamqa.info/answers/") || lower.includes("islamqa.info/")
      ) {
        priority = 100;
      } else if (lower.includes("islamqa.org/") || lower.includes("islamqa.info/")) {
        priority = 80;
      }

      // Cache verified live URL
      verificationCache.set(finalUrl, {
        valid: true,
        canonicalUrl: finalUrl,
        title,
        questionNo: qNo,
        checkedAt: Date.now(),
      });

      return {
        title,
        url: finalUrl,
        questionNo: qNo,
        verified: true,
        fromGrounding: true,
        priority,
      };
    })
  );

  const results: VerifiedSource[] = [];
  for (const r of resolvedResults) {
    if (r.status === "fulfilled" && r.value) {
      results.push(r.value);
    }
  }

  return results;
}

/**
 * Strictly verifies ANY URL (islamqa.info, islamqa.org, or any approved portal) via real HTTP GET.
 * NEVER blindly marks LLM-generated URLs as valid without confirming a real HTTP 200 non-404 page!
 */
export async function verifyIslamQAUrl(
  rawUrlOrId: string,
  preferredLang: "bn" | "en" | "ar" | "ur" = "bn",
  options: { fromGrounding?: boolean; selectedSources?: string[] } = {}
): Promise<{
  valid: boolean;
  canonicalUrl?: string;
  title?: string;
  questionNo?: string;
}> {
  if (!rawUrlOrId || typeof rawUrlOrId !== "string") {
    return { valid: false };
  }

  const trimmed = cleanRawUrl(rawUrlOrId);
  if (!trimmed) return { valid: false };

  // 1. Check if it's a known verified Hanafi archive record
  if (trimmed.includes("islamqa.org/hanafi/")) {
    const matched = HANAFI_ISLAMQA_DATABASE.find(
      (h) =>
        trimmed.toLowerCase().replace(/\/+$/, "") === h.url.toLowerCase().replace(/\/+$/, "")
    );
    if (matched) {
      return {
        valid: true,
        canonicalUrl: matched.url,
        title: preferredLang === "en" ? matched.titleEn : matched.titleBn,
        questionNo: matched.id,
      };
    }
  }

  // 2. Check if rawUrlOrId is an IslamQA.info fatwa number or URL
  let id = "";
  const isBareId = /^[০-৯0-9]{2,7}$/.test(trimmed);
  const isIslamQAInfo = trimmed.toLowerCase().includes("islamqa.info");

  if (isIslamQAInfo) {
    const m = trimmed.match(/\/answers\/(\d+)/i);
    if (m) id = m[1];
  } else if (isBareId) {
    id = convertBengaliDigitsToEnglish(trimmed);
  }

  // Check cache first
  const cacheKey = id && !trimmed.startsWith("http") ? `islamqa_id_${id}_${preferredLang}` : trimmed;
  const cached = getCached(cacheKey);
  if (cached) {
    return {
      valid: cached.valid,
      canonicalUrl: cached.canonicalUrl,
      title: cached.title,
      questionNo: cached.questionNo,
    };
  }

  // 3. Handle IslamQA.info fatwa ID verification with locale fallback (never return a 404 /bn/ link!)
  if (id) {
    const locales =
      preferredLang === "bn"
        ? ["bn", "en", "ar"]
        : preferredLang === "ar"
        ? ["ar", "en"]
        : preferredLang === "ur"
        ? ["ur", "en", "ar"]
        : ["en", "ar"];

    for (const loc of locales) {
      const testUrl = `https://islamqa.info/${loc}/answers/${id}`;
      const locCached = getCached(testUrl);
      if (locCached) {
        if (locCached.valid) {
          return {
            valid: true,
            canonicalUrl: locCached.canonicalUrl,
            title: locCached.title,
            questionNo: id,
          };
        }
        continue;
      }

      const inspected = await fetchAndInspectUrl(testUrl, {
        fromGrounding: options.fromGrounding,
        timeoutMs: 4500,
      });

      // Ensure it actually stayed on /answers/<id> and didn't redirect to an error/home page
      if (inspected.ok && inspected.finalUrl.includes(`/answers/${id}`)) {
        const known = KNOWN_VERIFIED[id];
        const title =
          inspected.title ||
          (known ? (preferredLang === "bn" ? known.titleBn : known.title) : `IslamQA Fatwa #${id}`);
        const entry: CacheEntry = {
          valid: true,
          canonicalUrl: inspected.finalUrl,
          title,
          questionNo: id,
          checkedAt: Date.now(),
        };
        verificationCache.set(testUrl, entry);
        verificationCache.set(cacheKey, entry);
        verificationCache.set(inspected.finalUrl, entry);
        return {
          valid: true,
          canonicalUrl: inspected.finalUrl,
          title,
          questionNo: id,
        };
      } else {
        verificationCache.set(testUrl, { valid: false, questionNo: id, checkedAt: Date.now() });
      }
    }

    verificationCache.set(cacheKey, { valid: false, questionNo: id, checkedAt: Date.now() });
    return { valid: false, questionNo: id };
  }

  // 4. Non-ID full URL: MUST be http(s) and on an approved domain
  if (!/^https?:\/\//i.test(trimmed)) {
    return { valid: false };
  }

  if (!isDomainApproved(trimmed)) {
    return { valid: false };
  }

  if (options.selectedSources && !isUrlAllowedForSelection(trimmed, options.selectedSources)) {
    return { valid: false };
  }

  // Reject bare homepages / category listings for article citations
  if (isGenericOrHomepageUrl(trimmed)) {
    return { valid: false };
  }

  // 5. LIVE HTTP VERIFICATION for EVERY external/LLM URL (zero blind trust!)
  const inspected = await fetchAndInspectUrl(trimmed, {
    fromGrounding: options.fromGrounding,
    timeoutMs: 5000,
  });

  if (!inspected.ok || !isDomainApproved(inspected.finalUrl) || isGenericOrHomepageUrl(inspected.finalUrl)) {
    verificationCache.set(trimmed, { valid: false, checkedAt: Date.now() });
    return { valid: false };
  }

  const finalUrl = cleanRawUrl(inspected.finalUrl);
  const qNo = extractQuestionNoFromUrl(finalUrl);
  const portalInfo = getApprovedPortalInfo(finalUrl, preferredLang);
  const title = inspected.title || portalInfo?.name || getHostname(finalUrl);

  const successEntry: CacheEntry = {
    valid: true,
    canonicalUrl: finalUrl,
    title,
    questionNo: qNo,
    checkedAt: Date.now(),
  };
  verificationCache.set(trimmed, successEntry);
  verificationCache.set(finalUrl, successEntry);

  return {
    valid: true,
    canonicalUrl: finalUrl,
    title,
    questionNo: qNo,
  };
}

function matchesKeywordStrict(lowerText: string, keyword: string): boolean {
  const kw = keyword.toLowerCase().trim();
  if (!kw) return false;
  if (/^[a-z0-9\s\-']+$/i.test(kw)) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(lowerText);
  }
  return lowerText.includes(kw);
}

/**
 * Smart Topical Matcher for IslamQA.info:
 * Matches ONLY against the user's question with strict word boundaries.
 * Returns [] if no cached fatwa genuinely matches (NEVER attaches unrelated fasting fatwas!).
 */
export function findTopicalIslamQAFatwas(
  userQuestion: string,
  preferredLang: "bn" | "en" | "ar" | "ur" = "bn"
): VerifiedSource[] {
  const lower = (userQuestion || "").toLowerCase().trim();
  if (!lower) return [];

  const TOPIC_RULES: { keywords: string[]; fatwaIds: string[] }[] = [
    {
      keywords: ["টুথপেস্ট", "দাঁত ব্রাশ", "মেসওয়াক", "মিসওয়াক", "মেসওয়াক", "toothpaste", "brushing teeth", "miswak", "siwak"],
      fatwaIds: ["1312", "108014"],
    },
    {
      keywords: ["ইনহেলার", "হাঁপানি", "শ্বাসকষ্ট", "inhaler", "asthma", "puffer"],
      fatwaIds: ["37650", "2299"],
    },
    {
      keywords: ["চোখের ড্রপ", "কানের ড্রপ", "eye drop", "eye drops", "ear drop", "ear drops"],
      fatwaIds: ["82857"],
    },
    {
      keywords: ["ইনজেকশন", "স্যালাইন", "ইনজেকশান", "ইনসুলিন", "injection", "saline", "iv drip", "insulin"],
      fatwaIds: ["37761", "2299"],
    },
    {
      keywords: ["রোজা ভঙ্গ", "রোজা ভাঙা", "রোজা ভাঙে", "what breaks fast", "breaks the fast", "invalidate fast"],
      fatwaIds: ["38023"],
    },
    {
      keywords: ["শেয়ার বাজার", "শেয়ার বাজার", "স্টক মার্কেট", "share market", "stock market", "buying shares"],
      fatwaIds: ["112445"],
    },
    {
      keywords: ["সুদ", "রিবা", "riba", "usury", "bank interest"],
      fatwaIds: ["22339", "98124"],
    },
    {
      keywords: ["নামাজ কাজা", "কাজা নামাজ", "ফজর কাজা", "missed prayer", "missed prayers", "oversleep", "overslept"],
      fatwaIds: ["20882", "111252"],
    },
    {
      keywords: ["বিমানে নামাজ", "বিমানে সালাত", "ট্রেনে নামাজ", "pray on an airplane", "pray on plane", "praying in vehicle"],
      fatwaIds: ["21869", "49885"],
    },
    {
      keywords: ["অজু সন্দেহ", "অজুর সন্দেহ", "ওয়াসওয়াসা", "ওয়াসওয়াসা", "waswas", "doubt wudu", "doubt wudhu"],
      fatwaIds: ["62839"],
    },
    {
      keywords: ["ঘুমালে অজু", "ঘুমে অজু", "sleep break wudu", "sleeping break wudu"],
      fatwaIds: ["36889"],
    },
    {
      keywords: ["প্রাণীর ছবি", "ডিজিটাল ড্রয়িং", "মুখমণ্ডল আঁকা", "drawing faces", "drawing animate", "tasweer"],
      fatwaIds: ["72915"],
    },
    {
      keywords: ["বিবাহের শর্ত", "বিয়ের শর্ত", "নিকাহের শর্ত", "conditions of marriage", "valid nikah"],
      fatwaIds: ["2127"],
    },
    {
      keywords: ["সদকায়ে জারিয়া", "সদকায়ে জারিয়া", "sadaqah jariyah"],
      fatwaIds: ["42384"],
    },
    {
      keywords: ["হিজাব", "নিকাব", "hijab", "niqab"],
      fatwaIds: ["10034"],
    },
    {
      keywords: ["ট্যাটু", "উল্কি", "tattoo", "tattoos"],
      fatwaIds: ["27143"],
    },
    {
      keywords: ["গান-বাজনা", "বাদ্যযন্ত্র", "musical instruments", "ruling on music"],
      fatwaIds: ["8827"],
    },
    {
      keywords: ["যাকাত হিসাব", "যাকাতের নিসাব", "zakat calculation", "nisab zakat"],
      fatwaIds: ["1859"],
    },
  ];

  for (const rule of TOPIC_RULES) {
    if (rule.keywords.some((k) => matchesKeywordStrict(lower, k))) {
      const results: VerifiedSource[] = [];
      for (const id of rule.fatwaIds) {
        const item = KNOWN_VERIFIED[id];
        if (item) {
          results.push({
            title: preferredLang === "bn" ? item.titleBn : item.title,
            url: item.url, // Verified canonical URL (will be locale-checked by verifyIslamQAUrl)
            questionNo: id,
            verified: true,
          });
        }
      }
      if (results.length > 0) return results;
    }
  }

  // Never attach an unrelated fallback fatwa!
  return [];
}

/**
 * Checks whether an ungrounded / LLM-cited source is obviously off-topic relative to the user's question.
 * Grounded sources from Google Search for the user's exact query are trusted on topic once HTTP-verified.
 */
const TOPIC_BUCKETS: { id: string; terms: string[] }[] = [
  { id: "fasting", terms: ["fast", "fasting", "ramadan", "suhoor", "iftar", "toothpaste", "miswak", "inhaler", "রোজা", "সিয়াম", "সিয়াম", "রমজান", "ইফতার", "সেহরি", "টুথপেস্ট", "ইনহেলার"] },
  { id: "divorce", terms: ["divorce", "talaq", "khula", "iddah", "remarry", "halala", "তালাক", "খুলা", "ইদ্দত", "হালালা"] },
  { id: "marriage", terms: ["marriage", "nikah", "mahr", "wedding", "spouse", "wife", "husband", "বিয়ে", "বিয়ে", "বিবাহ", "নিকাহ", "মোহর", "স্বামী", "স্ত্রী"] },
  { id: "prayer", terms: ["prayer", "salah", "salat", "namaz", "qada", "witr", "qasr", "fajr", "jummah", "নামাজ", "নামায", "সালাত", "বিতর", "কসর", "ফজর", "জুমআ", "কাজা"] },
  { id: "wudu", terms: ["wudu", "wudhu", "ablution", "ghusl", "tayammum", "najis", "impurity", "socks", "masah", "nail polish", "অজু", "ওযু", "গোসল", "তায়াম্মুম", "নাপাক", "মাসেহ"] },
  { id: "zakat", terms: ["zakat", "nisab", "charity", "sadaqah", "fidya", "যাকাত", "জাকাত", "নিসাব", "সদকা", "ফিদিয়া"] },
  { id: "finance", terms: ["riba", "interest", "bank", "loan", "stock", "share", "crypto", "bitcoin", "trading", "halal job", "সুদ", "রিবা", "ব্যাংক", "ঋণ", "লোন", "শেয়ার", "ক্রিপ্টো"] },
  { id: "food", terms: ["halal meat", "slaughter", "prawn", "shrimp", "crab", "lobster", "seafood", "alcohol", "mirin", "pork", "চিংড়ি", "কাঁকড়া", "জবেহ", "হালাল খাবার", "অ্যালকোহল"] },
  { id: "inheritance", terms: ["inheritance", "mirath", "estate", "will", "wasiyyah", "মীরাস", "উত্তরাধিকার", "সম্পত্তি বণ্টন", "অসিয়ত"] },
  { id: "hajj", terms: ["hajj", "umrah", "ihram", "tawaf", "হজ", "হজ্জ", "উমরাহ", "ইহরাম", "তাওয়াফ"] },
];

function detectTopicBuckets(text: string): Set<string> {
  const lower = (text || "").toLowerCase();
  const buckets = new Set<string>();
  for (const b of TOPIC_BUCKETS) {
    if (b.terms.some((t) => matchesKeywordStrict(lower, t))) {
      buckets.add(b.id);
    }
  }
  return buckets;
}

function isObviouslyOffTopic(userQuestion: string, sourceTitle: string, sourceUrl: string): boolean {
  const qBuckets = detectTopicBuckets(userQuestion);
  if (qBuckets.size === 0) return false; // Can't determine question bucket — don't falsely reject

  const sBuckets = detectTopicBuckets(`${sourceTitle} ${sourceUrl.replace(/[-_/]/g, " ")}`);
  if (sBuckets.size === 0) return false; // Generic title — don't falsely reject

  // Check if there is ANY shared topic bucket (also allow marriage <-> divorce overlap)
  for (const qb of qBuckets) {
    if (sBuckets.has(qb)) return false;
    if (qb === "divorce" && sBuckets.has("marriage")) return false;
    if (qb === "marriage" && sBuckets.has("divorce")) return false;
    if (qb === "prayer" && sBuckets.has("wudu")) return false;
    if (qb === "wudu" && sBuckets.has("prayer")) return false;
  }

  // Question is clearly in bucket X (e.g., divorce) while source is strictly in unrelated bucket Y (e.g., fasting)!
  return true;
}

/**
 * Scans markdown text and candidate sources:
 * 1. Live-verifies EVERY URL via HTTP GET (no broken 404 or dead-redirect links survive!).
 * 2. Strips any broken, unapproved, or off-topic hyperlinks from the markdown body.
 * 3. Never fabricates or injects unrelated fallback links or generic portal dumps.
 * 4. Formats a clean verified clickable References section using ONLY live-verified, topically relevant sources.
 */
export async function sanitizeAndVerifyAllLinks(
  markdownText: string,
  rawSources: RawCandidateSource[],
  fallbackSources: RawCandidateSource[] = [],
  preferredLanguage: string = "bn",
  userQuestion: string = "",
  selectedSources: string[] = ["all"]
): Promise<{
  sanitizedMarkdown: string;
  verifiedSources: VerifiedSource[];
}> {
  let cleanText = markdownText;
  const verifiedMap = new Map<string, VerifiedSource>();

  const isBengali = preferredLanguage === "bn";
  const langKey: "bn" | "en" | "ar" | "ur" =
    preferredLanguage === "ar"
      ? "ar"
      : preferredLanguage === "ur"
      ? "ur"
      : preferredLanguage === "en"
      ? "en"
      : "bn";

  const isHanafiSelected = selectedSources.includes("hanafi") && !selectedSources.includes("all");

  // Helper to add a verified source cleanly with topical relevance guard
  const addVerifiedSource = (src: VerifiedSource) => {
    if (!src.url || isGenericOrHomepageUrl(src.url)) return;
    if (!isUrlAllowedForSelection(src.url, selectedSources)) return;

    // Guard against off-topic sources (even if HTTP 200!)
    if (userQuestion && isObviouslyOffTopic(userQuestion, src.title, src.url)) {
      return;
    }

    const existing = verifiedMap.get(src.url);
    if (!existing || (src.priority ?? 0) > (existing.priority ?? 0) || (src.fromGrounding && !existing.fromGrounding)) {
      verifiedMap.set(src.url, src);
    }
  };

  // STEP 1: Verify candidate sources (grounding sources first, then other candidates) in parallel
  const uniqueCandidates = new Map<string, RawCandidateSource>();
  for (const src of rawSources) {
    if (!src?.url) continue;
    const cleaned = cleanRawUrl(src.url);
    if (!cleaned) continue;
    const prev = uniqueCandidates.get(cleaned);
    if (!prev || (src.fromGrounding && !prev.fromGrounding)) {
      uniqueCandidates.set(cleaned, { ...src, url: cleaned });
    }
  }

  await Promise.allSettled(
    Array.from(uniqueCandidates.values()).map(async (src) => {
      // If already resolved & verified by resolveGroundingChunks, trust directly after topical check
      if (src.fromGrounding && getCached(src.url)?.valid) {
        const cached = getCached(src.url)!;
        addVerifiedSource({
          title: cached.title || src.title || getHostname(src.url),
          url: cached.canonicalUrl || src.url,
          questionNo: cached.questionNo || src.questionNo,
          verified: true,
          fromGrounding: true,
          priority:
            isHanafiSelected && src.url.toLowerCase().includes("islamqa.org/hanafi/")
              ? 100
              : 80,
        });
        return;
      }

      const check = await verifyIslamQAUrl(src.url, langKey, {
        fromGrounding: src.fromGrounding,
        selectedSources,
      });
      if (check.valid && check.canonicalUrl) {
        addVerifiedSource({
          title: check.title || src.title || (check.questionNo ? `Fatwa #${check.questionNo}` : getHostname(check.canonicalUrl)),
          url: check.canonicalUrl,
          questionNo: check.questionNo || src.questionNo,
          verified: true,
          fromGrounding: src.fromGrounding,
          priority:
            isHanafiSelected && check.canonicalUrl.toLowerCase().includes("islamqa.org/hanafi/")
              ? 95
              : src.fromGrounding
              ? 80
              : 50,
        });
      }
    })
  );

  // STEP 2: Strip any LLM-generated "References / Sources" tail section BEFORE scanning body links
  // so dead/hallucinated URLs in the LLM's own footer don't leak into the body or waste checks.
  const refHeaderRegex = /\n*(?:---\s*\n+)?(?:###?\s*(?:📚\s*)?(?:তথ্যসূত্র|রেফারেন্স|ফতোয়া লিংক|ফতোয়া লিংক|হানাফী ফতোয়া রেফারেন্স|সরাসরি ফতোয়া রেফারেন্স|References|Sources|Verified Sources|IslamQA References|مراجع|مستند حوالہ جات)[^\n]*)[\s\S]*$/i;
  const refMatch = cleanText.match(refHeaderRegex);
  if (refMatch && refMatch.index !== undefined) {
    // Before stripping the footer, harvest any real live links that were in it (verify them!)
    const footerText = cleanText.slice(refMatch.index);
    const footerLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
    const footerLinks: { text: string; url: string }[] = [];
    let fm: RegExpExecArray | null;
    while ((fm = footerLinkRegex.exec(footerText)) !== null) {
      footerLinks.push({ text: fm[1], url: cleanRawUrl(fm[2]) });
    }
    await Promise.allSettled(
      footerLinks.map(async (fl) => {
        const check = await verifyIslamQAUrl(fl.url, langKey, { selectedSources });
        if (check.valid && check.canonicalUrl) {
          addVerifiedSource({
            title: check.title || fl.text,
            url: check.canonicalUrl,
            questionNo: check.questionNo,
            verified: true,
            priority: isHanafiSelected && check.canonicalUrl.toLowerCase().includes("islamqa.org/hanafi/") ? 90 : 45,
          });
        }
      })
    );
    cleanText = cleanText.slice(0, refMatch.index).trimEnd();
  }

  // STEP 3: Scan ALL markdown links [Text](URL) in the body text and verify EVERY SINGLE ONE live!
  const markdownLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  const bodyLinks: { full: string; text: string; url: string }[] = [];
  let lm: RegExpExecArray | null;
  while ((lm = markdownLinkRegex.exec(cleanText)) !== null) {
    bodyLinks.push({ full: lm[0], text: lm[1], url: cleanRawUrl(lm[2]) });
  }

  await Promise.allSettled(
    bodyLinks.map(async (item) => {
      // Never allow raw vertexaisearch redirect URLs in markdown text
      if (item.url.includes("vertexaisearch.cloud.google.com")) {
        cleanText = cleanText.split(item.full).join(`**${item.text}**`);
        return;
      }

      // If it's a generic homepage link mentioned inline (e.g., [IslamQA.info](https://islamqa.info)),
      // allow the inline portal mention if the domain is approved, but do NOT add homepages to verifiedSources.
      if (isGenericOrHomepageUrl(item.url) && isUrlAllowedForSelection(item.url, selectedSources)) {
        return;
      }

      const check = await verifyIslamQAUrl(item.url, langKey, { selectedSources });
      if (
        check.valid &&
        check.canonicalUrl &&
        !(userQuestion && isObviouslyOffTopic(userQuestion, check.title || item.text, check.canonicalUrl))
      ) {
        cleanText = cleanText.split(item.full).join(`[${item.text}](${check.canonicalUrl})`);
        addVerifiedSource({
          title: check.title || item.text,
          url: check.canonicalUrl,
          questionNo: check.questionNo,
          verified: true,
          priority: isHanafiSelected && check.canonicalUrl.toLowerCase().includes("islamqa.org/hanafi/") ? 90 : 50,
        });
      } else {
        // Broken, 404, unapproved, or off-topic link -> strip hyperlink to safe bold text!
        cleanText = cleanText.split(item.full).join(`**${item.text}**`);
      }
    })
  );

  // STEP 4: Protect valid markdown links & inline code, then check any unlinked IslamQA.info fatwa numbers
  // ONLY for explicit "IslamQA Fatwa #12345" / "ফতোয়া নং ১২৩৪৫" (NO chainedFatwaRegex that grabs Hadith numbers!)
  const protectedItems: { placeholder: string; original: string }[] = [];
  cleanText = cleanText.replace(/`([^`]+)`/g, (match) => {
    const placeholder = `__CODE_BLOCK_${protectedItems.length}__`;
    protectedItems.push({ placeholder, original: match });
    return placeholder;
  });
  cleanText = cleanText.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match) => {
    const placeholder = `__EXISTING_LINK_${protectedItems.length}__`;
    protectedItems.push({ placeholder, original: match });
    return placeholder;
  });

  // Also strip or verify any bare URLs left in plain text
  const bareUrlRegex = /https?:\/\/[^\s)<>"']+/gi;
  const bareUrls: string[] = [];
  let bu: RegExpExecArray | null;
  while ((bu = bareUrlRegex.exec(cleanText)) !== null) {
    bareUrls.push(cleanRawUrl(bu[0]));
  }
  for (const rawUrl of bareUrls) {
    if (isGenericOrHomepageUrl(rawUrl) && isUrlAllowedForSelection(rawUrl, selectedSources)) {
      continue;
    }
    const check = await verifyIslamQAUrl(rawUrl, langKey, { selectedSources });
    if (
      check.valid &&
      check.canonicalUrl &&
      !(userQuestion && isObviouslyOffTopic(userQuestion, check.title || "", check.canonicalUrl))
    ) {
      cleanText = cleanText.split(rawUrl).join(`[${check.title || rawUrl}](${check.canonicalUrl})`);
      addVerifiedSource({
        title: check.title || getHostname(check.canonicalUrl),
        url: check.canonicalUrl,
        questionNo: check.questionNo,
        verified: true,
      });
    } else {
      // Remove dead bare URL cleanly
      cleanText = cleanText.split(rawUrl).join("");
    }
  }

  // Only hyperlink explicit IslamQA fatwa numbers when not purely Hanafi
  if (!isHanafiSelected) {
    const explicitFatwaRegex = /((?:IslamQA(?:\.info)?\s*)?(?:ফতোয়া|ফতোয়া|fatwa)\s*(?:নং|নম্বর|no\.?|number|#)\s*\**)([০-৯0-9]{3,7})(\**)/gi;
    const foundFatwas: { match: string; prefix: string; digits: string; suffix: string }[] = [];
    let fm2: RegExpExecArray | null;
    while ((fm2 = explicitFatwaRegex.exec(cleanText)) !== null) {
      foundFatwas.push({ match: fm2[0], prefix: fm2[1], digits: fm2[2], suffix: fm2[3] });
    }

    for (const item of foundFatwas) {
      const id = convertBengaliDigitsToEnglish(item.digits);
      const check = await verifyIslamQAUrl(id, langKey, { selectedSources });
      if (
        check.valid &&
        check.canonicalUrl &&
        !(userQuestion && isObviouslyOffTopic(userQuestion, check.title || "", check.canonicalUrl))
      ) {
        const linkLabel = `${item.prefix}${item.digits}${item.suffix}`.trim();
        cleanText = cleanText.replace(item.match, `[${linkLabel}](${check.canonicalUrl})`);
        addVerifiedSource({
          title: check.title || (isBengali ? `ইসলামকিউএ ফতোয়া নং ${item.digits}` : `IslamQA Fatwa #${id}`),
          url: check.canonicalUrl,
          questionNo: id,
          verified: true,
        });
      }
    }
  }

  // Restore protected items
  for (const item of protectedItems) {
    cleanText = cleanText.replace(item.placeholder, item.original);
  }

  // STEP 5: If zero verified sources found so far, check ONLY genuine topical matches from fallback/archive
  if (verifiedMap.size === 0 && fallbackSources.length > 0) {
    for (const fb of fallbackSources) {
      const check = await verifyIslamQAUrl(fb.url, langKey, { selectedSources });
      if (
        check.valid &&
        check.canonicalUrl &&
        !(userQuestion && isObviouslyOffTopic(userQuestion, check.title || fb.title || "", check.canonicalUrl))
      ) {
        addVerifiedSource({
          title: check.title || fb.title || getHostname(check.canonicalUrl),
          url: check.canonicalUrl,
          questionNo: check.questionNo || fb.questionNo,
          verified: true,
        });
      }
    }
  }

  if (verifiedMap.size === 0 && userQuestion) {
    if (isHanafiSelected) {
      const hanafiMatches = findTopicalHanafiFatwas(userQuestion, langKey);
      for (const h of hanafiMatches) {
        addVerifiedSource({ ...h, priority: 95 });
      }
    } else if (
      selectedSources.includes("all") ||
      selectedSources.includes("hanbali") ||
      selectedSources.includes("salafi")
    ) {
      const topical = findTopicalIslamQAFatwas(userQuestion, langKey);
      for (const t of topical) {
        const check = await verifyIslamQAUrl(t.questionNo || t.url, langKey, { selectedSources });
        if (check.valid && check.canonicalUrl) {
          addVerifiedSource({
            title: check.title || t.title,
            url: check.canonicalUrl,
            questionNo: check.questionNo || t.questionNo,
            verified: true,
          });
        }
      }
    }
  }

  // STEP 6: Deduplicate by canonical URL / fatwa ID, rank by priority, cap to top 5 relevant verified sources
  const deduped = new Map<string, VerifiedSource>();
  for (const src of verifiedMap.values()) {
    const key = src.questionNo ? `${getHostname(src.url)}_${src.questionNo}` : src.url.toLowerCase().replace(/\/+$/, "");
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, src);
    } else {
      if ((src.priority ?? 0) > (existing.priority ?? 0)) {
        deduped.set(key, src);
      } else if (isBengali && src.url.includes("/bn/") && !existing.url.includes("/bn/")) {
        deduped.set(key, src);
      } else if (!isBengali && src.url.includes("/en/") && !existing.url.includes("/en/")) {
        deduped.set(key, src);
      }
    }
  }

  const verifiedSources = Array.from(deduped.values())
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
    .slice(0, 5);

  // STEP 7: Append cleanly formatted Verified Sources section ONLY if we actually have verified live sources
  if (verifiedSources.length > 0) {
    let formattedReferenceSection = "";
    if (isHanafiSelected) {
      formattedReferenceSection = isBengali
        ? `### 📚 হানাফী ফতোয়া রেফারেন্স ও সরাসরি তথ্যসূত্র লিঙ্ক:\n\n` +
          verifiedSources
            .map((s, idx) => {
              const bnNum = convertEnglishDigitsToBengali(String(idx + 1));
              return `${bnNum}. 📄 **[${s.title}](${s.url})**\n   *${s.url}*`;
            })
            .join("\n\n")
        : `### 📚 Verified Hanafi Fatwa References:\n\n` +
          verifiedSources
            .map((s, idx) => `${idx + 1}. 📄 **[${s.title}](${s.url})**\n   *${s.url}*`)
            .join("\n\n");
    } else if (preferredLanguage === "ar") {
      formattedReferenceSection =
        `### 📚 مراجع وروابط الفتاوى المعتمدة (Verified Sources):\n\n` +
        verifiedSources
          .map((s, idx) => {
            const label = s.title || (s.questionNo ? `فتوى رقم #${s.questionNo}` : "مرجع فقهي معتمد");
            return `${idx + 1}. 📄 **[${label}](${s.url})**\n   *${s.url}*`;
          })
          .join("\n\n");
    } else if (preferredLanguage === "ur") {
      formattedReferenceSection =
        `### 📚 مستند حوالہ جات و فتاویٰ لنکس (Verified Sources):\n\n` +
        verifiedSources
          .map((s, idx) => {
            const label = s.title || (s.questionNo ? `فتویٰ نمبر #${s.questionNo}` : "مستند شرعی ماخذ");
            return `${idx + 1}. 📄 **[${label}](${s.url})**\n   *${s.url}*`;
          })
          .join("\n\n");
    } else if (isBengali) {
      formattedReferenceSection =
        `### 📚 যাচাইকৃত ফতোয়া রেফারেন্স ও তথ্যসূত্র লিঙ্ক (Verified Sources):\n\n` +
        verifiedSources
          .map((s, idx) => {
            const bnNum = convertEnglishDigitsToBengali(String(idx + 1));
            const label = s.title || (s.questionNo ? `ফতোয়া নং ${convertEnglishDigitsToBengali(s.questionNo)}` : "প্রামাণ্য ফতোয়া উৎস");
            return `${bnNum}. 📄 **[${label}](${s.url})**\n   *${s.url}*`;
          })
          .join("\n\n");
    } else {
      formattedReferenceSection =
        `### 📚 Verified Fatwa References & Official Source Links:\n\n` +
        verifiedSources
          .map((s, idx) => {
            const label = s.title || (s.questionNo ? `Fatwa #${s.questionNo}` : "Official Source");
            return `${idx + 1}. 📄 **[${label}](${s.url})**\n   *${s.url}*`;
          })
          .join("\n\n");
    }

    cleanText = cleanText.trimEnd() + "\n\n---\n\n" + formattedReferenceSection;
  }

  return {
    sanitizedMarkdown: cleanText,
    verifiedSources,
  };
}
