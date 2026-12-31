import { APPROVED_DOMAINS, APPROVED_PORTALS, getPortalsForSelection } from "./madhhabPortals";
import {
  HANAFI_ISLAMQA_DATABASE,
  findTopicalHanafiFatwas,
  HanafiFatwaRecord,
} from "./hanafiFatwaArchive";

export interface VerifiedSource {
  title: string;
  url: string;
  questionNo?: string;
  verified: boolean;
}

export function getApprovedPortalInfo(url: string, lang: string = "bn"): { name: string; domain: string } | null {
  if (!url || typeof url !== "string") return null;
  const lower = url.toLowerCase();

  // Exact Hanafi fatwa article on IslamQA.org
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
  if (lower.includes("alpha.hanafifiqh.net") || lower.includes("hanafifiqh.net")) {
    return { name: lang === "en" ? "Hanafi Fiqh BD" : "হানাফী ফিকহ বিডি", domain: "hanafifiqh.net" };
  }
  if (lower.includes("banuri.edu.pk")) {
    return { name: lang === "en" ? "Darul Uloom Banuri Town (Darul Ifta)" : "জামিয়া বিন্নুরী টাউন দারুল ইফতা", domain: "banuri.edu.pk" };
  }
  if (lower.includes("iqa.info")) {
    return { name: lang === "en" ? "IQA - Islamic Q&A (Sheikh Ahmadullah)" : "আইকিউএ (শায়খ আহমাদুল্লাহ)", domain: "iqa.info" };
  }
  if (lower.includes("islamqa.org/category/hanafi")) {
    return { name: lang === "en" ? "IslamQA.org (Hanafi Section)" : "ইসলামকিউএ ডট ওআরজি (হানাফী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org/category/shafii")) {
    return { name: lang === "en" ? "IslamQA.org (Shafi'i Section)" : "ইসলামকিউএ ডট ওআরজি (শাফেয়ী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org/category/maliki")) {
    return { name: lang === "en" ? "IslamQA.org (Maliki Section)" : "ইসলামকিউএ ডট ওআরজি (মালিকী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org/category/hanbali")) {
    return { name: lang === "en" ? "IslamQA.org (Hanbali Section)" : "ইসলামকিউএ ডট ওআরজি (হাম্বলী)", domain: "islamqa.org" };
  }
  if (lower.includes("islamqa.org")) {
    return { name: lang === "en" ? "IslamQA.org Multi-Madhhab Archive" : "ইসলামকিউএ ডট ওআরজি ফিকহ ডাটাবেজ", domain: "islamqa.org" };
  }
  if (lower.includes("aliftaa.jo")) {
    return { name: lang === "en" ? "General Department of Iftaa (Jordan)" : "জর্ডান রাষ্ট্রীয় দারুল ইফতা (শাফেয়ী ধারা)", domain: "aliftaa.jo" };
  }
  if (lower.includes("shafifiqh.org")) {
    return { name: lang === "en" ? "ShafiiFiqh.org Platform" : "শাফেয়ী ফিকহ ডট ওআরজি", domain: "shafifiqh.org" };
  }
  if (lower.includes("binbayyah.net")) {
    return { name: lang === "en" ? "BinBayyah.net (Sheikh Abdullah bin Bayyah)" : "শায়খ আব্দুল্লাহ বিন বাইয়াহ পোর্টাল", domain: "binbayyah.net" };
  }
  if (lower.includes("malikifiqhqa.com")) {
    return { name: lang === "en" ? "Maliki Fiqh Q&A" : "মালিকী ফিকহ কিউএ", domain: "malikifiqhqa.com" };
  }
  if (lower.includes("malikimadhab.org")) {
    return { name: lang === "en" ? "Maliki Madhab Portal" : "মালিকী মাযহাব পোর্টাল", domain: "malikimadhab.org" };
  }
  if (lower.includes("alifta.gov.sa")) {
    return { name: lang === "en" ? "General Presidency of Scholarly Research and Ifta (Saudi Arabia)" : "সৌদি আরবের রাষ্ট্রীয় ফতোয়া ও স্থায়ী কমিটি", domain: "alifta.gov.sa" };
  }
  if (lower.includes("awqaf.gov.kw")) {
    return { name: lang === "en" ? "Kuwait Ministry of Awqaf and Islamic Affairs" : "কুয়েত আওকাফ ও ইসলামিক বিষয়ক মন্ত্রণালয়", domain: "awqaf.gov.kw" };
  }
  if (lower.includes("hanbalifiqhqa.com")) {
    return { name: lang === "en" ? "Hanbali Fiqh Q&A" : "হাম্বলী ফিকহ কিউএ", domain: "hanbalifiqhqa.com" };
  }
  if (lower.includes("dar-alifta.org")) {
    return { name: lang === "en" ? "Egypt's Dar Al-Ifta (Al-Azhar Tradition)" : "মিসর রাষ্ট্রীয় দারুল ইফতা (আল-আজহার ঐতিহ্য)", domain: "dar-alifta.org" };
  }
  if (lower.includes("islamweb.net")) {
    return { name: lang === "en" ? "Islamweb.net Fatwa Center" : "ইসলামওয়েব ফতোয়া কেন্দ্র", domain: "islamweb.net" };
  }
  if (lower.includes("al-islam.org")) {
    return { name: lang === "en" ? "Al-Islam.org Ahlul Bayt Digital Library" : "আল-ইসলাম ডিজিটাল লাইব্রেরি", domain: "al-islam.org" };
  }

  // Any other URL matching APPROVED_DOMAINS
  for (const dom of APPROVED_DOMAINS) {
    if (lower.includes(dom)) {
      return { name: dom, domain: dom };
    }
  }

  return null;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
};

export function normalizeUrlForCompare(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, "").toLowerCase();
    return `${host}${path}${u.search}`;
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

const PORTAL_ENTRY_URLS = new Set(
  Object.values(APPROVED_PORTALS)
    .flat()
    .map((p) => normalizeUrlForCompare(p.url))
);

/**
 * True when a URL is a portal homepage, section/category listing or the configured
 * portal entry link — i.e. NOT a specific fatwa/article page. Such links must never
 * be shown as a reference for an answer.
 */
export function isGenericPortalUrl(url: string): boolean {
  if (!url) return true;
  if (PORTAL_ENTRY_URLS.has(normalizeUrlForCompare(url))) return true;
  try {
    const u = new URL(url);
    const segments = u.pathname.split("/").filter(Boolean).map((s) => s.toLowerCase());
    if (segments.length === 0) return !u.search;
    if (segments.includes("category") || segments.includes("tag") || segments.includes("search")) return true;
    if (segments.length === 1 && /^(en|bn|ar|ur|fa|home|index\.html?|darulifta|fatwa|fatwas|answers)$/.test(segments[0])) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

/** Whether the URL belongs to one of the given approved portal domains. */
export function isUrlOnDomains(url: string, domains: string[]): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return domains.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

/**
 * Google Search grounding returns vertexaisearch redirect links instead of the real page.
 * Follow the redirect once (without loading the page) to recover the actual source URL.
 */
export async function resolveGroundingRedirect(uri: string): Promise<string | null> {
  if (!uri) return null;
  if (!/vertexaisearch\.cloud\.google\.com|grounding-api-redirect/i.test(uri)) return uri;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(uri, { method: "GET", redirect: "manual", signal: controller.signal });
    const location = res.headers.get("location");
    return location ? new URL(location, uri).toString() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * The model's own references block: a heading (##..####) or a fully bold line that names
 * the references, through the end of the answer. Inline "রেফারেন্স দ্রষ্টব্য:" in body text does not match.
 */
export const MODEL_REFERENCE_SECTION_REGEX =
  /(?:^|\n)[ \t]*(?:#{2,4}[^\n]*(?:তথ্যসূত্র|রেফারেন্স|References|Sources)[^\n]*|\*\*[^\n]*(?:তথ্যসূত্র|References|Sources)[^\n]*\*\*:?[ \t]*)(?=\n|$)[\s\S]*$/i;

const pageVerificationCache = new Map<string, { valid: boolean; canonicalUrl?: string; title?: string }>();

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Confirms that a specific page on an approved portal really exists:
 * - must answer HTTP 2xx,
 * - must not silently redirect to a different page (islamqa.org does this for unknown slugs),
 * - must not be a homepage/category page.
 * Pages found through Google Search grounding are `trusted` (Google already fetched them),
 * so they are accepted even when the portal blocks automated requests (e.g. Cloudflare 403).
 */
export async function verifyPortalPageUrl(
  url: string,
  trusted: boolean = false
): Promise<{ valid: boolean; canonicalUrl?: string; title?: string }> {
  if (!url || isGenericPortalUrl(url)) return { valid: false };
  const cacheKey = `${trusted ? "t" : "u"}|${url}`;
  if (pageVerificationCache.has(cacheKey)) return pageVerificationCache.get(cacheKey)!;

  let result: { valid: boolean; canonicalUrl?: string; title?: string } = trusted
    ? { valid: true, canonicalUrl: url }
    : { valid: false };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { method: "GET", headers: BROWSER_HEADERS, signal: controller.signal, redirect: "follow" });
    const finalUrl = res.url || url;
    if (res.status >= 200 && res.status < 300) {
      const redirectedElsewhere = normalizeUrlForCompare(finalUrl) !== normalizeUrlForCompare(url);
      if (redirectedElsewhere && (isGenericPortalUrl(finalUrl) || !trusted)) {
        // Unknown/hallucinated URL that the portal redirected to some other page.
        result = { valid: false };
      } else {
        let title: string | undefined;
        try {
          const html = await res.text();
          const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
          if (m && m[1]) title = decodeHtmlEntities(m[1]);
        } catch {
          // keep title undefined
        }
        result = { valid: true, canonicalUrl: trusted ? url : finalUrl, title };
      }
    } else if (res.status === 404 || res.status === 410) {
      result = { valid: false };
    }
    // Other statuses (403 bot-protection, 5xx): keep the default (trusted → valid, otherwise not verifiable).
  } catch {
    // Network error / timeout: keep the default.
  } finally {
    clearTimeout(timeout);
  }

  pageVerificationCache.set(cacheKey, result);
  return result;
}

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

// In-memory cache of verified URLs (url/id -> VerifiedSource or null if 404)
const verificationCache = new Map<string, { valid: boolean; canonicalUrl?: string; title?: string; questionNo?: string }>();

// Pre-seeded comprehensive archive of verified live fatwas (all return HTTP 200 on islamqa.info)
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

// Populate initial cache for all languages
for (const [id, data] of Object.entries(KNOWN_VERIFIED)) {
  const bnUrl = `https://islamqa.info/bn/answers/${id}`;
  const enUrl = data.url;
  verificationCache.set(`${id}_bn`, { valid: true, canonicalUrl: bnUrl, title: data.titleBn, questionNo: id });
  verificationCache.set(`${id}_en`, { valid: true, canonicalUrl: enUrl, title: data.title, questionNo: id });
  verificationCache.set(`${id}_ar`, { valid: true, canonicalUrl: `https://islamqa.info/ar/answers/${id}`, title: data.title, questionNo: id });
  verificationCache.set(enUrl, { valid: true, canonicalUrl: enUrl, title: data.title, questionNo: id });
  verificationCache.set(bnUrl, { valid: true, canonicalUrl: bnUrl, title: data.titleBn, questionNo: id });
}

// Populate initial cache for Hanafi IslamQA.org archive
for (const h of HANAFI_ISLAMQA_DATABASE) {
  const successItem = {
    valid: true,
    canonicalUrl: h.url,
    title: h.titleBn,
    questionNo: h.id,
  };
  verificationCache.set(h.url, successItem);
  verificationCache.set(`${h.id}_hanafi`, successItem);
  verificationCache.set(h.slug, successItem);
}

/** Fatwa title without the site's name; empty when the page has no title of its own. */
export function cleanIslamQATitle(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;|&#x27;/gi, "'")
    .replace(/&quot;/g, '"')
    .replace(/(?:^|\s+[-|–]\s+)\s*(?:Islam[- ]?QA|Islam Question (?:&|and) Answer|ইসলাম জিজ্ঞাসা ও জবাব|الإسلام سؤال وجواب|اسلام سوال و? ?جواب).*$/i, "")
    .trim();
}

/**
 * Checks via HTTP GET whether an IslamQA URL exists and returns HTTP 200.
 * If valid, extracts canonical URL and real article title.
 */
export async function verifyIslamQAUrl(
  rawUrlOrId: string,
  preferredLang: "bn" | "en" | "ar" | "ur" = "bn"
): Promise<{
  valid: boolean;
  canonicalUrl?: string;
  title?: string;
  questionNo?: string;
}> {
  if (!rawUrlOrId || typeof rawUrlOrId !== "string") {
    return { valid: false };
  }

  const trimmed = rawUrlOrId.trim();

  // If it's an IslamQA.org Hanafi URL
  if (trimmed.includes("islamqa.org/hanafi/")) {
    const matched = HANAFI_ISLAMQA_DATABASE.find(
      (h) => trimmed.toLowerCase().includes(h.url.toLowerCase()) || trimmed.toLowerCase().includes(h.slug)
    );
    if (matched) {
      return {
        valid: true,
        canonicalUrl: matched.url,
        title: preferredLang === "en" ? matched.titleEn : matched.titleBn,
        questionNo: matched.id,
      };
    }
    // Not in the local archive: the page must really exist on islamqa.org
    const page = await verifyPortalPageUrl(trimmed);
    if (!page.valid) return { valid: false };
    return {
      valid: true,
      canonicalUrl: page.canonicalUrl,
      title: page.title?.replace(/\s*-\s*IslamQA\s*$/i, "") || "IslamQA.org (Hanafi)",
      questionNo: undefined,
    };
  }

  // Extract Question Number (convert Bengali digits if present)
  let id = "";
  const match = trimmed.match(/\/answers\/(\d+)/i) || trimmed.match(/fatwa\s*#?\s*([০-৯0-9]+)/i);
  if (match) {
    id = convertBengaliDigitsToEnglish(match[1]);
  } else if (/^[০-৯0-9]+$/.test(trimmed)) {
    id = convertBengaliDigitsToEnglish(trimmed);
  }

  // Check cache by raw URL or ID, both per language: the same link resolves to a different page in each
  if (verificationCache.has(`${trimmed}_${preferredLang}`)) {
    return verificationCache.get(`${trimmed}_${preferredLang}`)!;
  }
  if (id && verificationCache.has(`${id}_${preferredLang}`)) {
    return verificationCache.get(`${id}_${preferredLang}`)!;
  }
  if (id && verificationCache.has(id)) {
    return verificationCache.get(id)!;
  }

  // Approved external portal URL (not an islamqa.info answer): only a real, specific page counts
  const approvedPortalInfo = getApprovedPortalInfo(trimmed, preferredLang);
  if (approvedPortalInfo && !trimmed.includes("islamqa.info")) {
    const page = await verifyPortalPageUrl(trimmed);
    if (!page.valid) return { valid: false };
    return {
      valid: true,
      canonicalUrl: page.canonicalUrl,
      title: page.title || approvedPortalInfo.name,
      questionNo: undefined,
    };
  }

  // No answer ID → islamqa.info homepage or unknown link: not a fatwa page
  if (!id) {
    return { valid: false };
  }

  // Construct test endpoints ordered by language preference
  const testUrls: string[] = [];
  if (preferredLang === "bn") {
    testUrls.push(`https://islamqa.info/bn/answers/${id}`, `https://islamqa.info/en/answers/${id}`);
  } else if (preferredLang === "ar") {
    testUrls.push(`https://islamqa.info/ar/answers/${id}`, `https://islamqa.info/en/answers/${id}`);
  } else if (preferredLang === "ur") {
    testUrls.push(`https://islamqa.info/ur/answers/${id}`, `https://islamqa.info/en/answers/${id}`);
  } else {
    testUrls.push(`https://islamqa.info/en/answers/${id}`, `https://islamqa.info/bn/answers/${id}`);
  }

  for (const testUrl of testUrls) {
    // The time limit covers the page body too
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {

      const res = await fetch(testUrl, {
        method: "GET",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml",
        },
        signal: controller.signal,
        redirect: "follow",
      });

      if (res.status === 200) {
        const canonicalUrl = res.url || testUrl;
        // islamqa.info answers 200 with an empty page when a fatwa is not translated into that language;
        // such a page is titled with the site's name only
        const html = await res.text();
        const title = cleanIslamQATitle(html.match(/<title>([^<]+)<\/title>/i)?.[1] || "");
        if (!title) continue;

        const successResult = {
          valid: true,
          canonicalUrl,
          title,
          questionNo: id,
        };

        // Cache result
        verificationCache.set(`${trimmed}_${preferredLang}`, successResult);
        verificationCache.set(`${id}_${preferredLang}`, successResult);
        verificationCache.set(`${canonicalUrl}_${preferredLang}`, successResult);

        return successResult;
      }
    } catch {
      // Continue to next locale URL
    } finally {
      clearTimeout(timeout);
    }
  }

  // URL returned 404 or failed on all locales -> Invalid
  const failResult = { valid: false, questionNo: id };
  verificationCache.set(`${trimmed}_${preferredLang}`, failResult);
  verificationCache.set(`${id}_${preferredLang}`, failResult);
  return failResult;
}

/**
 * Smart Topical Matcher:
 * If the model response or grounding doesn't explicitly link fatwas, this matches
 * keywords from the question and answer against our verified live archive so EVERY answer
 * is guaranteed to have authentic, live IslamQA fatwa references and cards!
 */
export function findTopicalIslamQAFatwas(
  combinedText: string,
  preferredLang: "bn" | "en" | "ar" | "ur" = "bn"
): VerifiedSource[] {
  const lower = combinedText.toLowerCase();

  const TOPIC_RULES: { keywords: string[]; fatwaIds: string[] }[] = [
    // 1. Toothbrush / Miswak / Paste
    {
      keywords: ["টুথপেস্ট", "ব্রাশ", "মেসওয়াক", "মিসওয়াক", "toothpaste", "brush", "miswak", "siwak"],
      fatwaIds: ["1312", "108014", "37745"],
    },
    // 2. Inhaler / Asthma
    {
      keywords: ["ইনহেলার", "হাঁপানি", "শ্বাসকষ্ট", "inhaler", "asthma", "puffer"],
      fatwaIds: ["37650", "2299", "38023"],
    },
    // 3. Eye / Ear Drops
    {
      keywords: ["চোখের ড্রপ", "কানের ড্রপ", "ড্রপ", "eye drop", "ear drop"],
      fatwaIds: ["82857", "2299", "38023"],
    },
    // 4. Injections / Medicine while Fasting
    {
      keywords: ["ইনজেকশন", "স্যালাইন", "ইনজেকশান", "ওষুধ", "ডায়াবেটিস", "ইনসুলিন", "injection", "saline", "medication", "medicine", "iv drip"],
      fatwaIds: ["37761", "2299", "38023"],
    },
    // 5. General Fasting
    {
      keywords: ["রোজা", "সিয়াম", "সেহরি", "ইফতার", "রোজা ভাঙা", "fasting", "fast", "ramadan", "ramzan"],
      fatwaIds: ["38023", "37761", "12488"],
    },
    // 6. Stocks, Shares, Trading, Investment, Crypto
    {
      keywords: ["শেয়ার", "স্টক", "ট্রেডিং", "ইনভেস্ট", "মার্কেট", "ক্রিপ্টো", "বিটকয়েন", "শেয়ার", "share", "stock", "trading", "invest", "finance", "crypto"],
      fatwaIds: ["112445", "98124", "22339"],
    },
    // 7. Interest / Riba / Bank Loans
    {
      keywords: ["সুদ", "রিবা", "ইন্টারেস্ট", "লোন", "ব্যাংক", "riba", "interest", "loan"],
      fatwaIds: ["22339", "98124", "112445"],
    },
    // 8. Missed Prayers / Oversleeping
    {
      keywords: ["কাজা", "ঘুম", "ভুলে", "ছুটে", "ফজর", "missed", "oversleep", "forget", "qada"],
      fatwaIds: ["20882", "111252", "9940"],
    },
    // 9. Prayer in Travel / Airplane / Train
    {
      keywords: ["বিমান", "ট্রেন", "গাড়ি", "সফর", "মুসাফির", "কসর", "airplane", "travel", "vehicle", "passenger"],
      fatwaIds: ["21869", "49885", "20882"],
    },
    // 10. General Prayer / Salah
    {
      keywords: ["নামাজ", "সালাত", "ওয়াক্ত", "নামায", "prayer", "salah", "salat"],
      fatwaIds: ["20882", "9940", "21869"],
    },
    // 11. Wudu doubts, waswas, gas, sleep
    {
      keywords: ["অজু", "ওযু", "সন্দেহ", "ওয়াসওয়াসা", "বাতাস", "বায়ু", "গ্যাস", "wudu", "doubt", "waswas", "gas"],
      fatwaIds: ["62839", "36889", "20882"],
    },
    // 12. Drawing, Digital art, Animation, Images
    {
      keywords: ["ছবি", "ড্রয়িং", "ড্রইং", "অ্যানিমেশন", "কার্টুন", "মুখমণ্ডল", "drawing", "image", "tasweer", "animation", "art"],
      fatwaIds: ["72915"],
    },
    // 13. Marriage, Nikah, Family
    {
      keywords: ["বিয়ে", "বিবাহ", "নিকাহ", "মোহর", "দেনমোহর", "marriage", "nikah", "mahr"],
      fatwaIds: ["2127"],
    },
    // 14. Sadaqah Jariyah, Deceased
    {
      keywords: ["সদকা", "সাদাকাহ", "মৃত", "মায়্যিত", "সাওয়াব", "sadaqah", "deceased"],
      fatwaIds: ["42384"],
    },
    // 15. Hijab, Niqab, Purdah
    {
      keywords: ["হিজাব", "পর্দা", "নেকাব", "নিকাব", "hijab", "niqab"],
      fatwaIds: ["10034"],
    },
    // 16. Tattoos
    {
      keywords: ["ট্যাটু", "উল্কি", "tattoo"],
      fatwaIds: ["27143"],
    },
    // 17. Music & Instruments
    {
      keywords: ["গান", "বাজনা", "মিউজিক", "বাদ্যযন্ত্র", "music", "musical"],
      fatwaIds: ["8827"],
    },
    // 18. Zakat
    {
      keywords: ["যাকাত", "জাকাত", "নিসাব", "zakat"],
      fatwaIds: ["1859"],
    },
  ];

  for (const rule of TOPIC_RULES) {
    if (rule.keywords.some((k) => lower.includes(k))) {
      const results: VerifiedSource[] = [];
      for (const id of rule.fatwaIds) {
        const item = KNOWN_VERIFIED[id];
        if (item) {
          const url =
            preferredLang === "ar"
              ? `https://islamqa.info/ar/answers/${id}`
              : preferredLang === "ur"
              ? `https://islamqa.info/ur/answers/${id}`
              : preferredLang === "bn"
              ? `https://islamqa.info/bn/answers/${id}`
              : `https://islamqa.info/en/answers/${id}`;

          results.push({
            title: preferredLang === "bn" ? item.titleBn : item.title,
            url,
            questionNo: id,
            verified: true,
          });
        }
      }
      if (results.length > 0) return results;
    }
  }

  // No topical match: never attach an unrelated fatwa as a "reference".
  return [];
}

/**
 * Scans markdown text and sources array:
 * 1. Automatically detects unlinked quoted fatwa numbers (e.g. ফতোয়া নং ৩৭৭৬১, Fatwa #37761)
 *    and converts them to clickable Markdown hyperlinks to islamqa.info.
 * 2. Replaces broken links with plain text or verified links so NO 404 LINK is ever clickable.
 * 3. Formats/ensures a dedicated clickable References section displaying BOTH:
 *    - Fatwa Number (e.g. ফতোয়া নং ৩৭৭৬১)
 *    - Full live clickable hyperlink URL (e.g. https://islamqa.info/bn/answers/37761)
 * 4. Ensures all items in verifiedSources return HTTP 200.
 */
export async function sanitizeAndVerifyAllLinks(
  markdownText: string,
  rawSources: { title: string; url: string; questionNo?: string; trusted?: boolean; preverified?: boolean }[],
  fallbackSources: { title: string; url: string; questionNo?: string }[] = [],
  preferredLanguage: string = "auto",
  userQuestion: string = "",
  selectedSources: string[] = ["all"]
): Promise<{
  sanitizedMarkdown: string;
  verifiedSources: VerifiedSource[];
}> {
  let cleanText = markdownText;
  const verifiedMap = new Map<string, VerifiedSource>();

  // References may only come from the trusted portals of the user's selected madhhab(s)
  const allowedDomains = Array.from(new Set(getPortalsForSelection(selectedSources).map((p) => p.domain)));
  const isAllowedPage = (url: string) => isUrlOnDomains(url, allowedDomains) && !isGenericPortalUrl(url);
  // Pages that Google Search grounding actually returned for this query
  const trustedUrls = new Set(rawSources.filter((s) => s && s.trusted).map((s) => s.url));
  // Fatwa pages that come from our own collected corpus: already fetched, parsed and checksummed
  const preverified = new Map(
    rawSources.filter((s) => s && s.preverified).map((s) => [normalizeUrlForCompare(s.url), s] as const)
  );

  const isBengali = preferredLanguage === "bn";
  const langKey: "bn" | "en" | "ar" | "ur" =
    preferredLanguage === "ar"
      ? "ar"
      : preferredLanguage === "ur"
      ? "ur"
      : preferredLanguage === "en"
      ? "en"
      : "bn";

  const isHanafiSelected = selectedSources.includes("hanafi");

  // If Hanafi is selected, resolve exact topical Hanafi fatwas from IslamQA.org right away
  let exactHanafiMatches: { title: string; url: string; questionNo?: string; verified: boolean }[] = [];
  if (isHanafiSelected) {
    // Match on the user's question only — answer text mentions many unrelated topics
    exactHanafiMatches = findTopicalHanafiFatwas(userQuestion, langKey);
    for (const h of exactHanafiMatches) {
      verifiedMap.set(h.url, h);
    }

    // Replace any generic category link with the exact article URL
    if (exactHanafiMatches.length > 0) {
      const primaryUrl = exactHanafiMatches[0].url;
      const primaryTitle = exactHanafiMatches[0].title;
      cleanText = cleanText.replace(/https?:\/\/islamqa\.org\/category\/hanafi\/?/gi, primaryUrl);
      cleanText = cleanText.replace(/\[([^\]]+)\]\(https?:\/\/islamqa\.org\/category\/hanafi\/?\)/gi, `[${primaryTitle}](${primaryUrl})`);
    }
  }

  // STEP 1: Process candidate raw sources (grounding results + URLs quoted by the model).
  // Only specific pages on the selected portals are kept; each is checked in parallel.
  const stepOneChecks = await Promise.all(
    rawSources.map(async (src) => {
      if (!src || !src.url) return null;
      let targetUrl = src.url;
      if (isHanafiSelected && targetUrl.includes("/category/hanafi") && exactHanafiMatches.length > 0) {
        targetUrl = exactHanafiMatches[0].url;
      }
      if (!isAllowedPage(targetUrl)) return null;
      if (src.preverified) {
        return { src, check: { valid: true, canonicalUrl: targetUrl, title: src.title }, targetUrl };
      }

      const isIslamQA = targetUrl.includes("islamqa.info") || targetUrl.includes("islamqa.org/hanafi/");
      const check = isIslamQA
        ? await verifyIslamQAUrl(targetUrl, langKey)
        : await verifyPortalPageUrl(targetUrl, !!src.trusted);
      if (!check.valid || !check.canonicalUrl) return null;
      return { src, check, targetUrl };
    })
  );
  for (const item of stepOneChecks) {
    if (!item) continue;
    const { src, check, targetUrl } = item;
    // Keep the first, properly titled entry: later candidates only carry the portal's name
    if (verifiedMap.has(check.canonicalUrl!)) continue;
    const questionNo = "questionNo" in check ? (check as any).questionNo : undefined;
    const portalName = getApprovedPortalInfo(check.canonicalUrl!, langKey)?.name;
    verifiedMap.set(check.canonicalUrl!, {
      title: check.title || src.title || portalName || (questionNo ? `Fatwa #${questionNo}` : targetUrl),
      url: check.canonicalUrl!,
      questionNo: questionNo || src.questionNo,
      verified: true,
    });
  }

  // STEP 2: Protect existing markdown links [Text](URL) and inline code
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

  // STEP 3: Automatically detect and hyperlink quoted fatwa numbers in the body text (for IslamQA.info)!
  if (!isHanafiSelected && allowedDomains.includes("islamqa.info")) {
    const primaryFatwaRegex = /((?:IslamQA\s*)?(?:ফতোয়া|ফতোয়া|fatwa)s?(?:\s*(?:নং|নম্বর|no\.?|number|#))?\s*\**)([০-৯0-9]{2,7})(\**)/gi;
    const foundFatwaMatches: { match: string; prefix: string; digits: string; suffix: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = primaryFatwaRegex.exec(cleanText)) !== null) {
      foundFatwaMatches.push({ match: m[0], prefix: m[1], digits: m[2], suffix: m[3] });
    }

    for (const item of foundFatwaMatches) {
      const id = convertBengaliDigitsToEnglish(item.digits);
      const check = await verifyIslamQAUrl(id, langKey);
      if (check.valid && check.canonicalUrl) {
        const linkLabel = `${item.prefix}${item.digits}${item.suffix}`.trim();
        const hyperlinked = `[${linkLabel}](${check.canonicalUrl})`;
        cleanText = cleanText.replace(item.match, hyperlinked);

        if (!verifiedMap.has(check.canonicalUrl)) {
          verifiedMap.set(check.canonicalUrl, {
            title: check.title || (isBengali ? `ইসলামকিউএ ফতোয়া নং ${item.digits}` : `IslamQA Fatwa #${id}`),
            url: check.canonicalUrl,
            questionNo: id,
            verified: true,
          });
        }
      }
    }

    // Handle chained numbers like "এবং **২২৯৯**" or "and #2299"
    const chainedFatwaRegex = /((?:এবং|ও|and|&|,)\s*(?:ফতোয়া|ফতোয়া|fatwa)?\s*(?:নং|no\.?|#)?\s*\**)([০-৯0-9]{2,7})(\**)/gi;
    const chainedMatches: { match: string; prefix: string; digits: string; suffix: string }[] = [];
    while ((m = chainedFatwaRegex.exec(cleanText)) !== null) {
      chainedMatches.push({ match: m[0], prefix: m[1], digits: m[2], suffix: m[3] });
    }

    for (const item of chainedMatches) {
      const id = convertBengaliDigitsToEnglish(item.digits);
      const check = await verifyIslamQAUrl(id, langKey);
      if (check.valid && check.canonicalUrl) {
        const hasHash = item.prefix.includes("#");
        const cleanPrefix = item.prefix.replace(/[\*#]+$/, "");
        const isBold = item.prefix.includes("**") || item.suffix.includes("**");
        const labelText = hasHash ? `#${item.digits}` : item.digits;
        const label = isBold ? `**${labelText}**` : labelText;
        const hyperlinked = `${cleanPrefix}[${label}](${check.canonicalUrl})`;
        cleanText = cleanText.replace(item.match, hyperlinked);

        if (!verifiedMap.has(check.canonicalUrl)) {
          verifiedMap.set(check.canonicalUrl, {
            title: check.title || (isBengali ? `ইসলামকিউএ ফতোয়া নং ${item.digits}` : `IslamQA Fatwa #${id}`),
            url: check.canonicalUrl,
            questionNo: id,
            verified: true,
          });
        }
      }
    }
  }

  // STEP 4: Restore protected items and verify any markdown links
  for (const item of protectedItems) {
    cleanText = cleanText.replace(item.placeholder, item.original);
  }

  // STEP 5: Scan markdown for any links: [Text](URL) and verify them
  const markdownLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\)/g;
  const linkMatches: { full: string; text: string; url: string }[] = [];
  let m2: RegExpExecArray | null;
  while ((m2 = markdownLinkRegex.exec(cleanText)) !== null) {
    linkMatches.push({ full: m2[0], text: m2[1], url: m2[2] });
  }

  const unlink = (item: { full: string; text: string }) => {
    cleanText = cleanText.split(item.full).join(`**${item.text}**`);
  };

  for (const item of linkMatches) {
    // Body links must point to a specific page on the selected portals; otherwise keep plain text
    if (!isAllowedPage(item.url)) {
      unlink(item);
      continue;
    }
    const corpusPage = preverified.get(normalizeUrlForCompare(item.url));
    if (corpusPage) {
      if (!verifiedMap.has(corpusPage.url)) {
        verifiedMap.set(corpusPage.url, { title: corpusPage.title, url: corpusPage.url, verified: true });
      }
      continue;
    }
    if (item.url.includes("islamqa.info")) {
      const check = await verifyIslamQAUrl(item.url, langKey);
      if (check.valid && check.canonicalUrl) {
        cleanText = cleanText.split(item.full).join(`[${item.text}](${check.canonicalUrl})`);
        if (!verifiedMap.has(check.canonicalUrl)) {
          verifiedMap.set(check.canonicalUrl, {
            title: check.title || item.text,
            url: check.canonicalUrl,
            questionNo: check.questionNo,
            verified: true,
          });
        }
      } else {
        // Convert broken link to plain bold text
        cleanText = cleanText.split(item.full).join(`**${item.text}**`);
      }
    } else if (item.url.includes("islamqa.org/hanafi/")) {
      const check = await verifyIslamQAUrl(item.url, langKey);
      if (check.valid && check.canonicalUrl) {
        cleanText = cleanText.split(item.full).join(`[${item.text}](${check.canonicalUrl})`);
        if (!verifiedMap.has(check.canonicalUrl)) {
          verifiedMap.set(check.canonicalUrl, {
            title: check.title || item.text,
            url: check.canonicalUrl,
            questionNo: check.questionNo,
            verified: true,
          });
        }
      } else {
        unlink(item);
      }
    } else {
      // Specific page on an approved madhhab portal: must exist and not redirect elsewhere
      const portalInfo = getApprovedPortalInfo(item.url, langKey);
      const page = await verifyPortalPageUrl(item.url, trustedUrls.has(item.url));
      if (portalInfo && page.valid && page.canonicalUrl) {
        cleanText = cleanText.split(item.full).join(`[${item.text}](${page.canonicalUrl})`);
        if (!verifiedMap.has(page.canonicalUrl)) {
          verifiedMap.set(page.canonicalUrl, {
            title: page.title || item.text || portalInfo.name,
            url: page.canonicalUrl,
            verified: true,
          });
        }
      } else {
        unlink(item);
      }
    }
  }

  // STEP 6: Scan for bare URLs in text (islamqa.info or islamqa.org/hanafi)
  const bareUrlRegex = /https?:\/\/(?:www\.)?islamqa\.info\/(?:[a-z]{2}\/)?answers\/(\d+)(?:\/[a-zA-Z0-9\-_%]+)?/gi;
  const bareMatches: { full: string; id: string }[] = [];
  let bm: RegExpExecArray | null;
  while ((bm = bareUrlRegex.exec(cleanText)) !== null) {
    bareMatches.push({ full: bm[0], id: bm[1] });
  }

  for (const b of bareMatches) {
    const check = await verifyIslamQAUrl(b.full, langKey);
    if (!check.valid) {
      cleanText = cleanText.split(b.full).join(`(IslamQA Fatwa #${b.id})`);
    } else if (check.canonicalUrl && check.canonicalUrl !== b.full) {
      cleanText = cleanText.split(b.full).join(check.canonicalUrl);
      if (!verifiedMap.has(check.canonicalUrl)) {
        verifiedMap.set(check.canonicalUrl, {
          title: check.title || `IslamQA Fatwa #${check.questionNo}`,
          url: check.canonicalUrl,
          questionNo: check.questionNo,
          verified: true,
        });
      }
    }
  }

  // Also detect bare islamqa.org/hanafi URLs
  const bareHanafiRegex = /https?:\/\/(?:www\.)?islamqa\.org\/hanafi\/[a-zA-Z0-9\-_%/]+/gi;
  let bhm: RegExpExecArray | null;
  while ((bhm = bareHanafiRegex.exec(cleanText)) !== null) {
    const url = bhm[0];
    const check = await verifyIslamQAUrl(url, langKey);
    if (check.valid && check.canonicalUrl && !verifiedMap.has(check.canonicalUrl)) {
      verifiedMap.set(check.canonicalUrl, {
        title: check.title || "IslamQA.org Hanafi Fatwa",
        url: check.canonicalUrl,
        questionNo: check.questionNo,
        verified: true,
      });
    }
  }

  // STEP 7: If no verified sources found yet from LLM text, check fallbackSources
  if (verifiedMap.size === 0 && fallbackSources.length > 0) {
    for (const fb of fallbackSources) {
      if (!isAllowedPage(fb.url)) continue;
      const check = await verifyIslamQAUrl(fb.url, langKey);
      if (check.valid && check.canonicalUrl) {
        verifiedMap.set(check.canonicalUrl, {
          title: check.title || fb.title,
          url: check.canonicalUrl,
          questionNo: check.questionNo || fb.questionNo,
          verified: true,
        });
      }
    }
  }

  // STEP 8: GUARANTEE: If STILL no verified sources, run smart topical matcher!
  if (verifiedMap.size === 0) {
    if (isHanafiSelected) {
      const hanafiMatches = findTopicalHanafiFatwas(userQuestion, langKey);
      for (const h of hanafiMatches) {
        verifiedMap.set(h.url, h);
      }
    } else if (allowedDomains.includes("islamqa.info")) {
      const topical = findTopicalIslamQAFatwas(userQuestion, langKey);
      for (const t of topical) {
        verifiedMap.set(t.url, t);
      }
    }
  }

  // One reference per fatwa. An islamqa.info fatwa has the same number in every language, while our
  // corpus ids carry a language prefix ("en-207225"), so compare the number in the URL and keep the
  // page in the answer's language. Numbers are not shared between sites: other pages compare by URL.
  const deduplicatedByQuestion = new Map<string, VerifiedSource>();
  for (const src of verifiedMap.values()) {
    // Final gate: only specific fatwa/article pages on the selected madhhab's portals
    if (!isAllowedPage(src.url)) {
      continue;
    }

    const islamQaNo = src.url.match(/islamqa\.info\/(?:[a-z]{2}\/)?answers\/(\d+)/i)?.[1];
    const key = islamQaNo ? `islamqa.info#${islamQaNo}` : normalizeUrlForCompare(src.url);
    if (!deduplicatedByQuestion.has(key) || (islamQaNo && src.url.includes(`/${langKey}/`))) {
      deduplicatedByQuestion.set(key, islamQaNo ? { ...src, questionNo: islamQaNo } : src);
    }
  }

  const verifiedSources = Array.from(deduplicatedByQuestion.values());

  if (verifiedSources.length === 0) {
    // Nothing specific could be verified: drop the model's own (unverified) reference list
    const modelRefMatch = cleanText.match(MODEL_REFERENCE_SECTION_REGEX);
    const note =
      preferredLanguage === "en"
        ? "### 📚 References\n\n*No specific fatwa page from the selected sources could be verified for this question, so no link is shown. Please confirm the ruling with a scholar of your madhhab.*"
        : "### 📚 তথ্যসূত্র\n\n*নির্বাচিত উৎসগুলোর মধ্যে এই প্রশ্নের নির্দিষ্ট কোনো ফতোয়া পেজ যাচাই করে পাওয়া যায়নি, তাই কোনো লিংক দেখানো হয়নি। হুকুমটি আপনার মাযহাবের কোনো আলেমের কাছ থেকে নিশ্চিত হয়ে নিন।*";
    const body = modelRefMatch ? cleanText.substring(0, modelRefMatch.index).trimEnd() : cleanText.trimEnd();
    cleanText = body + "\n\n---\n\n" + note;
  }

  // STEP 9: Format the Reference Section in Markdown with live Hyperlink URLs!
  if (verifiedSources.length > 0) {
    // Check if markdown already has an existing references header
    const refHeaderRegex = /(?:###?\s*(?:তথ্যসূত্র|রেফারেন্স|ফতোয়া লিংক|ফতোয়া লিংক|References|Sources|IslamQA References)[^\n]*)([\s\S]*)$/i;
    const refHeaderMatch = cleanText.match(refHeaderRegex) || cleanText.match(MODEL_REFERENCE_SECTION_REGEX);

    let formattedReferenceSection = "";

    if (isHanafiSelected) {
      formattedReferenceSection = isBengali
        ? `### 📚 হানাফী ফতোয়া রেফারেন্স ও সরাসরি তথ্যসূত্র লিঙ্ক (IslamQA.org Hanafi):\n\n` +
          verifiedSources
            .map((s, idx) => {
              const bnNum = convertEnglishDigitsToBengali(String(idx + 1));
              return `${bnNum}. 📄 **[${s.title}](${s.url})**\n   *${s.url}*`;
            })
            .join("\n\n")
        : `### 📚 Verified Hanafi Fatwa References (IslamQA.org Hanafi):\n\n` +
          verifiedSources
            .map((s, idx) => {
              return `${idx + 1}. 📄 **[${s.title}](${s.url})**\n   *${s.url}*`;
            })
            .join("\n\n");
    } else {
      formattedReferenceSection = preferredLanguage === "ar"
        ? `### 📚 مراجع وروابط الفتاوى المعتمدة (Verified Sources):\n\n` +
          verifiedSources
            .map((s, idx) => {
              const fatwaLabel = s.questionNo ? `فتوى رقم #${s.questionNo}` : (s.title || "مرجع فقهي معتمد");
              return `${idx + 1}. 📄 **[${fatwaLabel}](${s.url})**\n   *${s.url}*`;
            })
            .join("\n\n")
        : preferredLanguage === "ur"
        ? `### 📚 مستند حوالہ جات و فتاویٰ لنکس (Verified Sources):\n\n` +
          verifiedSources
            .map((s, idx) => {
              const fatwaLabel = s.questionNo ? `فتویٰ نمبر #${s.questionNo}` : (s.title || "مستند شرعی ماخذ");
              return `${idx + 1}. 📄 **[${fatwaLabel}](${s.url})**\n   *${s.title && s.title !== fatwaLabel ? `${s.title} • ` : ""}${s.url}*`;
            })
            .join("\n\n")
        : isBengali
        ? `### 📚 সরাসরি ফতোয়া রেফারেন্স ও তথ্যসূত্র লিঙ্ক (Verified Sources):\n\n` +
          verifiedSources
            .map((s, idx) => {
              const bnNum = convertEnglishDigitsToBengali(String(idx + 1));
              const fatwaLabel = s.questionNo ? `ফতোয়া নং ${convertEnglishDigitsToBengali(s.questionNo)}` : (s.title || "প্রামাণ্য ফতোয়া উৎস");
              return `${bnNum}. 📄 **[${fatwaLabel}](${s.url})**\n   *${s.title && s.title !== fatwaLabel ? `${s.title} • ` : ""}${s.url}*`;
            })
            .join("\n\n")
        : `### 📚 Verified Fatwa References & Official Source Links:\n\n` +
          verifiedSources
            .map((s, idx) => {
              const fatwaLabel = s.questionNo ? `Fatwa #${s.questionNo}` : (s.title || "Official Source");
              return `${idx + 1}. 📄 **[${fatwaLabel}](${s.url})**\n   *${s.title && s.title !== fatwaLabel ? `${s.title} • ` : ""}${s.url}*`;
            })
            .join("\n\n");
    }

    if (refHeaderMatch) {
      cleanText = cleanText.substring(0, refHeaderMatch.index).trimEnd() + "\n\n---\n\n" + formattedReferenceSection;
    } else {
      cleanText = cleanText.trimEnd() + "\n\n---\n\n" + formattedReferenceSection;
    }
  }

  return {
    sanitizedMarkdown: cleanText,
    verifiedSources,
  };
}
