/**
 * Corpus retrieval for Search Fatwa (thesis Ch. 3.3): the answer is grounded in passages from our own
 * collected corpus (pipeline/data/index) instead of live web search.
 *
 * Query handling for Bengali / Banglish / English (thesis Ch. 3.3, q' = N(q)):
 *   1. a fiqh glossary maps common Bengali + Banglish terms to the English terms used in the corpus;
 *   2. an LLM rewrite turns the full question into English search keywords (skipped for English input);
 * the original question is still what the generator answers.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { GoogleGenAI } from "@google/genai";
import { searchBm25, tokenize, type Bm25Index } from "../pipeline/lib/bm25";
import type { ChunkRecord } from "../pipeline/lib/chunker";
import { getPortalsForSelection } from "./madhhabPortals";

const INDEX_DIR = path.join(process.cwd(), "pipeline", "data", "index");

/** App source keys → madhhab labels used in the corpus URLs */
const SELECTION_TO_CORPUS_MADHHAB: Record<string, string> = {
  hanafi: "hanafi",
  shafeyi: "shafii",
  maliki: "maliki",
  hanbali: "hanbali",
};

const GLOSSARY: { match: RegExp; en: string }[] = [
  { match: /দাবা|\bdaba\b|\bdaaba\b/i, en: "chess" },
  { match: /তাস|\btash\b/i, en: "cards" },
  { match: /রোজা|রোযা|সিয়াম|সাওম|\broza\b|\broja\b|\brojar\b|\bsiyam\b/i, en: "fasting fast" },
  { match: /ইনহেলার|\binhaler\b/i, en: "inhaler asthma" },
  { match: /ইনজেকশন|ইনজেকশান|স্যালাইন|\binjection\b/i, en: "injection" },
  { match: /নামাজ|নামায|সালাত|\bnamaz\b|\bnamaj\b|\bnamaz\b|\bsalat\b/i, en: "prayer salah" },
  { match: /কাজা|কাযা|\bkaza\b|\bqaza\b/i, en: "missed prayers qada" },
  { match: /যাকাত|জাকাত|\bzakat\b|\bjakat\b/i, en: "zakat" },
  { match: /ফিতরা|ফিতর|\bfitra\b/i, en: "zakat al-fitr" },
  { match: /সুদ|রিবা|ইন্টারেস্ট|\bsud\b|\briba\b/i, en: "interest riba" },
  { match: /মর্টগেজ|বন্ধক|গৃহঋণ|\bmortgage\b/i, en: "mortgage" },
  { match: /ট্যাটু|উল্কি|\btattoo\b/i, en: "tattoo" },
  { match: /বিয়ে|বিবাহ|নিকাহ|\bbiye\b|\bbie\b|\bnikah\b/i, en: "marriage nikah" },
  { match: /মোহর|মহর|\bmohor\b/i, en: "mahr" },
  { match: /হিজাব|পর্দা|নিকাব|নেকাব|\bhijab\b|\bporda\b|\bnikab\b/i, en: "hijab niqab" },
  { match: /গান|বাজনা|মিউজিক|বাদ্যযন্ত্র|\bgaan\b|\bgan\b|\bmusic\b/i, en: "music musical instruments" },
  { match: /ছবি|ফটো|ড্রয়িং|\bchobi\b|\bphoto\b/i, en: "pictures photography animate" },
  { match: /খেলা|\bkhela\b|\bkhele\b/i, en: "play" },
  { match: /মাহরাম|\bmahram\b/i, en: "mahram" },
  { match: /ইস্তিখারা|\bistikhara\b/i, en: "istikhara" },
  { match: /তাহাজ্জুদ|\btahajjud\b/i, en: "tahajjud" },
  { match: /জানাযা|জানাজা|\bjanaza\b/i, en: "funeral janazah" },
  { match: /কুরবানি|কোরবানি|\bqurbani\b|\bkurbani\b/i, en: "qurbani udhiyah sacrifice" },
  { match: /তালাক|\btalak\b|\btalaq\b/i, en: "divorce talaq" },
  { match: /ওযু|অজু|ওজু|\bozu\b|\bwudu\b/i, en: "wudu ablution" },
  { match: /হায়েজ|হায়েয|মাসিক|\bhaiz\b/i, en: "menstruation haid" },
  { match: /সফর|ভ্রমণ|মুসাফির|\bsofor\b|\bsafar\b/i, en: "travel traveling" },
  { match: /কসর|কছর|\bkasr\b|\bqasr\b/i, en: "qasr" },
  { match: /শবে কদর|লাইলাতুল কদর|\bshob[e ]?qadr\b/i, en: "night of power qadr" },
  { match: /গোসল|ফরজ গোসল|\bgosol\b|\bghusl\b/i, en: "ghusl bath" },
  { match: /তায়াম্মুম|\btayammum\b/i, en: "tayammum" },
  { match: /হজ|হজ্জ|উমরা|ওমরা|ইহরাম|\bhajj\b|\bumrah\b|\bomra\b/i, en: "hajj umrah ihram" },
  { match: /মিরাস|উত্তরাধিকার|ওয়ারিশ|সম্পত্তি বণ্টন|\bmiras\b/i, en: "inheritance estate heirs" },
  { match: /অসিয়ত|ওসিয়ত|উইল|\bwasiyat\b/i, en: "bequest will" },
  { match: /ধূমপান|সিগারেট|বিড়ি|ভেপ|\bsigaret\b|\bsmoking\b/i, en: "smoking cigarette" },
  { match: /মদ্যপান|মদ খাওয়া|মদ পান|অ্যালকোহল|\bmod\b|\balcohol\b/i, en: "alcohol" },
  { match: /গোশত|মাংস|জবাই|জবেহ|\bgosht\b|\bmangsho\b/i, en: "meat slaughter halal meat" },
  { match: /জেলাটিন|\bgelatin\b/i, en: "gelatin" },
  { match: /ঔষধ|ওষুধ|টিকা|ভ্যাকসিন|অপারেশন|\boshudh\b|\bvaccine\b/i, en: "medicine vaccine" },
  { match: /দাড়ি|\bdari\b|\bbeard\b/i, en: "beard" },
  { match: /চুল|\bchul\b/i, en: "hair" },
  { match: /স্বর্ণ|সোনা|রেশম|\bsona\b/i, en: "gold silk" },
  { match: /কুকুর|\bkukur\b/i, en: "dog" },
  { match: /বিড়াল|\bbiral\b/i, en: "cat" },
  { match: /কসম|শপথ|মান্নত|কাফফারা|\bkosom\b|\bmannat\b/i, en: "oath vow kaffarah" },
  { match: /মসজিদ|\bmasjid\b|\bmosjid\b/i, en: "mosque masjid" },
  { match: /জুমা|জুম্মা|\bjuma\b|\bjumma\b/i, en: "jumuah friday prayer" },
  { match: /কুরআন|কোরআন|তিলাওয়াত|\bquran\b|\bkoran\b/i, en: "quran recitation" },
  { match: /দোয়া|দুআ|জিকির|যিকির|\bdoa\b|\bdua\b|\bzikir\b/i, en: "dua dhikr" },
  { match: /বিতর|বেতর|তারাবি|নফল|\bbitir\b|\btarabi\b|\btaraweeh\b/i, en: "witr taraweeh nafl" },
  { match: /ব্যবসা|শেয়ার|স্টক|ক্রিপ্টো|বিটকয়েন|\bbebsa\b|\bcrypto\b|\bbitcoin\b/i, en: "business trade shares stocks cryptocurrency" },
  { match: /ঋণ|কর্জ|লোন|\bloan\b|\brin\b/i, en: "loan debt" },
  { match: /বীমা|ইন্স্যুরেন্স|\binsurance\b/i, en: "insurance" },
  { match: /ইদ্দত|ইদ্দাত|খোলা|\biddat\b|\bkhula\b/i, en: "iddah khula" },
  { match: /সদকা|সাদাকা|\bsadaka\b|\bsadaqa\b/i, en: "sadaqah charity" },
  { match: /ইফতার|সেহরি|সাহরি|\biftar\b|\bsehri\b/i, en: "iftar suhoor" },
  { match: /ভিডিও গেম|গেম|\bgame\b|\bgames\b/i, en: "video games" },
  { match: /কবর|দাফন|\bkobor\b/i, en: "grave burial" },
  { match: /পোশাক|প্যান্ট|টাখনু|\bposhak\b/i, en: "clothing trousers" },
];

interface LoadedIndex {
  bm25: Bm25Index;
  chunks: ChunkRecord[];
}

let loaded: LoadedIndex | null | undefined;

/** Loads the index once; returns null when it has not been built yet (retrieval then stays off). */
export async function loadCorpusIndex(): Promise<LoadedIndex | null> {
  if (loaded !== undefined) return loaded;
  try {
    const bm25: Bm25Index = JSON.parse(await readFile(path.join(INDEX_DIR, "bm25.json"), "utf8"));
    const chunks: ChunkRecord[] = (await readFile(path.join(INDEX_DIR, "chunks.jsonl"), "utf8"))
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    loaded = { bm25, chunks };
    console.log(`[retrieval] corpus index loaded: ${chunks.length} passages`);
  } catch {
    loaded = null;
    console.log("[retrieval] no corpus index found (run: npx tsx pipeline/build-index.ts) — corpus retrieval disabled");
  }
  return loaded;
}

export function glossaryTerms(question: string): string[] {
  return GLOSSARY.filter((g) => g.match.test(question)).map((g) => g.en);
}

const isPlainEnglish = (q: string) => !/[ঀ-৿؀-ۿ]/.test(q) && /\b(the|is|are|what|how|can|does|do|it|in|of)\b/i.test(q);

/** Rewrites a Bengali/Banglish/Arabic question into English search keywords with the LLM. */
async function llmKeywords(ai: GoogleGenAI, question: string): Promise<string> {
  for (const model of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: `Translate this Islamic jurisprudence question (it may be Bengali, Banglish/romanized Bengali, Arabic or English) into a short English search query of 4-12 keywords, using the usual English fiqh terms (e.g. chess, fasting, inhaler, zakat, riba, nikah, makruh). Output only the keywords.\n\nQuestion: ${question}`,
        config: { temperature: 0, maxOutputTokens: 60 },
      });
      const text = (res.text || "").replace(/[\r\n]+/g, " ").trim();
      if (text) return text;
    } catch {
      // try next model / fall back to glossary only
    }
  }
  return "";
}

export interface EvidencePassage {
  label: string; // "E1", "E2", …
  chunk: ChunkRecord;
  score: number;
}

export interface RetrievalResult {
  searchQuery: string;
  queryRewrite: { glossary: string[]; llm: string };
  evidence: EvidencePassage[];
  /** One entry per fatwa, in rank order */
  fatwas: { url: string; title: string; madhhab: string; institution: string; fatwaId: string; originalSourceUrl?: string }[];
}

/**
 * Ruling / question words carry no topic: they match almost every fatwa, so they must not decide
 * whether a passage is evidence for the question.
 */
const GENERIC_TOKENS = new Set(
  tokenize(
    "halal haram permissible impermissible permitted allowed forbidden prohibited makruh disliked ruling rule rules hukum fatwa fatwas islam islamic sharia shariah fiqh madhhab madhab madhahib madhhabs madhabs mazhab school schools opinion view views scholar scholars according question answer muslim muslims law laws regarding ruling evidence condition conditions"
  )
);

/** IDF-weighted share of the question's topic terms that appear in a passage (0..1). */
function topicCoverage(idx: LoadedIndex, topicTokens: string[], chunkTokens: Set<string>): number {
  let total = 0;
  let hit = 0;
  for (const t of topicTokens) {
    const df = idx.bm25.postings[t]?.length || 0;
    if (df === 0) continue; // a term no passage contains cannot tell passages apart

    const idf = Math.log(1 + (idx.bm25.docCount - df + 0.5) / (df + 0.5));
    total += idf;
    if (chunkTokens.has(t)) hit += idf;
  }
  return total > 0 ? hit / total : 0;
}

const MIN_TOPIC_COVERAGE = 0.5;
const MAX_FATWAS = 5;
const MAX_PASSAGES_PER_FATWA = 2;
const EVIDENCE_BUDGET_CHARS = 7000; // thesis B: evidence context budget
const MIN_TOP_SCORE = 3; // below this the best match is too weak to call evidence
const RELATIVE_CUTOFF = 0.35; // keep passages scoring at least 35% of the best one

export async function retrieveEvidence(ai: GoogleGenAI, question: string, selectedSources: string[]): Promise<RetrievalResult | null> {
  const idx = await loadCorpusIndex();
  if (!idx) return null;

  // Only madhhabs whose selected portal list actually contains the corpus source
  const allowedDomains = new Set(getPortalsForSelection(selectedSources).map((p) => p.domain));
  const madhhabs = selectedSources.includes("all")
    ? null
    : selectedSources.map((s) => SELECTION_TO_CORPUS_MADHHAB[s]).filter(Boolean);
  if (madhhabs && madhhabs.length === 0) return { searchQuery: "", queryRewrite: { glossary: [], llm: "" }, evidence: [], fatwas: [] };

  const glossary = glossaryTerms(question);
  const llm = isPlainEnglish(question) ? "" : await llmKeywords(ai, question);
  const searchQuery = [question, ...glossary, llm].filter(Boolean).join(" ");

  const allow = (i: number) => {
    const c = idx.chunks[i];
    return allowedDomains.has(c.source) && (!madhhabs || madhhabs.includes(c.madhhab));
  };
  const hits = searchBm25(idx.bm25, searchQuery, 30, allow);
  if (!hits.length || hits[0].score < MIN_TOP_SCORE) {
    return { searchQuery, queryRewrite: { glossary, llm }, evidence: [], fatwas: [] };
  }

  // Topic terms: the English terms from the glossary / LLM rewrite (or the English question itself),
  // without generic ruling words. A passage is evidence only if it covers the topic.
  const topicSource = glossary.length || llm ? [...glossary, llm].join(" ") : question;
  const topicTokens = [...new Set(tokenize(topicSource))].filter((t) => !GENERIC_TOKENS.has(t) && /^[a-z]/.test(t));

  const cutoff = hits[0].score * RELATIVE_CUTOFF;
  const perFatwa = new Map<string, number>();
  const fatwaOrder: string[] = [];
  const evidence: EvidencePassage[] = [];
  let budget = EVIDENCE_BUDGET_CHARS;
  for (const h of hits) {
    if (h.score < cutoff) break;
    const c = idx.chunks[h.docIndex];
    if (topicTokens.length > 0) {
      const chunkTokens = new Set(tokenize(`${c.title}\n${c.question}\n${c.text}`));
      if (topicCoverage(idx, topicTokens, chunkTokens) < MIN_TOPIC_COVERAGE) continue;
    }
    const key = `${c.source}:${c.fatwaId}`;
    if (!perFatwa.has(key) && fatwaOrder.length >= MAX_FATWAS) continue;
    if ((perFatwa.get(key) || 0) >= MAX_PASSAGES_PER_FATWA) continue;
    if (c.text.length > budget) continue;
    budget -= c.text.length;
    if (!perFatwa.has(key)) fatwaOrder.push(key);
    perFatwa.set(key, (perFatwa.get(key) || 0) + 1);
    evidence.push({ label: `E${evidence.length + 1}`, chunk: c, score: h.score });
  }

  const fatwas = fatwaOrder.map((key) => {
    const c = evidence.find((e) => `${e.chunk.source}:${e.chunk.fatwaId}` === key)!.chunk;
    return { url: c.url, title: c.title, madhhab: c.madhhab, institution: c.institution, fatwaId: c.fatwaId, originalSourceUrl: c.originalSourceUrl };
  });
  return { searchQuery, queryRewrite: { glossary, llm }, evidence, fatwas };
}

/** Evidence block for the prompt: each passage with its fatwa page URL and metadata. */
export function formatEvidenceForPrompt(r: RetrievalResult): string {
  return r.evidence
    .map(
      (e) =>
        `[${e.label}] Fatwa: "${e.chunk.title}" — ${e.chunk.madhhab} / ${e.chunk.institution}\nURL: ${e.chunk.url}\nQuestion asked: ${e.chunk.question.slice(0, 400)}\nPassage (${e.chunk.chunkIndex + 1}/${e.chunk.chunkCount}):\n${e.chunk.text}`
    )
    .join("\n\n---\n\n");
}
