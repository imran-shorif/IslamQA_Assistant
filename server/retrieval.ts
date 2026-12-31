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
import { tokenize } from "../pipeline/lib/bm25";
import { CorpusDb, type SearchFilter } from "../pipeline/lib/corpusDb";
import type { ChunkRecord } from "../pipeline/lib/chunker";
import { getPortalsForSelection } from "./madhhabPortals";
import { createHash } from "node:crypto";
import { rerankScores, loadReranker, RERANK_MODELS, type RerankModelKey } from "../pipeline/lib/rerank";
import { embedQuery, getEmbedder, loadDenseIndex, rrfFuse, searchDense, RRF_RHO, type DenseIndex } from "../pipeline/lib/dense";

const INDEX_DIR = process.env.CORPUS_INDEX_DIR || path.join(process.cwd(), "pipeline", "data", "index");

/** App source keys → madhhab labels used in the corpus URLs */
const SELECTION_TO_CORPUS_MADHHAB: Record<string, string> = {
  hanafi: "hanafi",
  shafeyi: "shafii",
  maliki: "maliki",
  hanbali: "hanbali",
  salafi: "salafi",
  bibidh: "contemporary",
  shia: "shia",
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
  /** SQLite chunk store + FTS5 BM25 index (pipeline/data/index/corpus.db) */
  db: CorpusDb;
  /** Array-like view over db: chunks[i] reads passage i from SQLite */
  chunks: ChunkRecord[];
  /** null when the dense index is missing or stale: retrieval then falls back to BM25 only */
  dense: DenseIndex | null;
}

let loaded: LoadedIndex | null | undefined;

/** Loads the indexes once; returns null when they have not been built yet (retrieval then stays off). */
export async function loadCorpusIndex(): Promise<LoadedIndex | null> {
  if (loaded !== undefined) return loaded;
  try {
    const db = CorpusDb.open(INDEX_DIR);
    if (!db) throw new Error("corpus.db missing");
    const chunks = db.chunksView();
    db.passageLabels(); // load (or on first run build) the per-passage filter labels up front
    let dense = await loadDenseIndex(INDEX_DIR);
    if (dense) {
      const meta = JSON.parse(await readFile(path.join(INDEX_DIR, "dense.json"), "utf8"));
      if (dense.count !== db.count || meta.chunkIdsSha256 !== db.meta("chunkIdsSha256")) {
        console.log("[retrieval] dense index is stale (run: npx tsx pipeline/build-dense.ts) — using BM25 only");
        dense = null;
      }
    }
    loaded = { db, chunks, dense };
    console.log(`[retrieval] corpus index loaded: ${db.count} passages, dense: ${dense ? `${dense.model} (${dense.dim}d)` : "off"}`);
    // Warm the query encoder in the background so the first question does not wait for it
    if (dense) getEmbedder().catch((e) => console.log(`[retrieval] query encoder failed to load: ${e?.message || e}`));
    if (DEFAULT_RERANK) loadReranker(DEFAULT_RERANK).catch((e) => console.log(`[retrieval] reranker failed to load: ${e?.message || e}`));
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
  bm25?: { score: number; rank: number };
  dense?: { score: number; rank: number };
  /** Cross-encoder logit, when reranking ran */
  rerank?: number;
}

export interface RetrievalResult {
  searchQuery: string;
  queryRewrite: { glossary: string[]; llm: string };
  /** Retrieval mode actually used (hybrid falls back to bm25 when the dense index is missing) */
  mode: RetrievalMode;
  /** Cross-encoder that reordered the evidence (null: fusion order kept) */
  reranker?: RerankModelKey | null;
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
    "halal haram permissible impermissible permitted allowed forbidden prohibited makruh disliked ruling rule rules hukum fatwa fatwas islam islamic sharia shariah fiqh madhhab madhab madhahib madhhabs madhabs mazhab hanafi hanafis shafii shafi shafis shafiee maliki malikis hanbali hanbalis salafi salafis sunni jurists jurisprudence requirement requirements school schools opinion view views scholar scholars according question answer muslim muslims law laws regarding ruling evidence condition conditions"
  )
);

/** IDF-weighted share of the question's topic terms that appear in a passage (0..1). */
function topicCoverage(idx: LoadedIndex, topicTokens: string[], chunkTokens: Set<string>): number {
  let total = 0;
  let hit = 0;
  for (const t of topicTokens) {
    const df = idx.db.df(t);
    if (df === 0) continue; // a term no passage contains cannot tell passages apart

    const idf = Math.log(1 + (idx.db.docCount - df + 0.5) / (df + 0.5));
    total += idf;
    if (chunkTokens.has(t)) hit += idf;
  }
  return total > 0 ? hit / total : 0;
}

const MIN_TOPIC_COVERAGE = 0.5;
const MAX_FATWAS = 5;
const MAX_PASSAGES_PER_FATWA = 2;
const EVIDENCE_BUDGET_CHARS = 7000; // thesis B: evidence context budget
const MIN_TOP_SCORE = 3; // BM25: below this the best match is too weak to call evidence
const RELATIVE_CUTOFF = 0.35; // BM25: keep passages scoring at least 35% of the best one
const K_LEXICAL = 30; // k_ℓ: BM25 candidates
const K_DENSE = 30; // k_d: dense candidates
const DENSE_MIN_SIM = 0.82; // dense: cosine below this is not evidence on its own
const DENSE_MARGIN = 0.04; // dense: keep passages within this margin of the best cosine
/** Without topic terms (no glossary/LLM match) a dense-only hit must be clearly on topic */
const DENSE_MIN_SIM_NO_TOPIC = 0.86;

export type RetrievalMode = "bm25" | "dense" | "hybrid";
export const DEFAULT_RETRIEVAL_MODE: RetrievalMode = (process.env.RETRIEVAL_MODE as RetrievalMode) || "hybrid";

export interface RetrievalOptions {
  mode?: RetrievalMode;
  /** Topic-coverage filter (on by default); experiments can switch it off */
  topicFilter?: boolean;
  /** Skip the LLM rewrite (offline tests / ablation) */
  noLlm?: boolean;
  /** Cross-encoder reranker, or null for none (default: RERANK_MODEL env, else "minilm") */
  rerank?: RerankModelKey | null;
}

const RERANK_TOP_N = 20; // candidates the cross-encoder reads
const RERANK_MARGIN = 6; // drop passages whose rerank logit is more than this below the best one
const envRerank = (process.env.RERANK_MODEL || "minilm").toLowerCase();
export const DEFAULT_RERANK: RerankModelKey | null = envRerank === "off" ? null : envRerank in RERANK_MODELS ? (envRerank as RerankModelKey) : "minilm";

export interface Candidate {
  docIndex: number;
  /** Fusion score (RRF), or the single list's score in bm25 / dense mode */
  score: number;
  bm25?: { score: number; rank: number };
  dense?: { score: number; rank: number };
}

/**
 * Candidate generation (thesis Ch. 3.3): BM25 top-k_ℓ and dense top-k_d over the allowed passages,
 * merged with Reciprocal Rank Fusion. Each candidate keeps both lists' scores and ranks so the
 * evidence gate and the evaluation can see why it was retrieved.
 */
export async function rankCandidates(
  idx: LoadedIndex,
  searchQuery: string,
  allow: (i: number) => boolean,
  mode: RetrievalMode,
  /** The same restriction as `allow`, applied inside the SQLite BM25 query (omit: whole corpus) */
  filter: SearchFilter = {}
): Promise<{ mode: RetrievalMode; candidates: Candidate[] }> {
  const effective: RetrievalMode = mode !== "bm25" && !idx.dense ? "bm25" : mode;
  const lexical = effective === "dense" ? [] : idx.db.search(searchQuery, K_LEXICAL, filter);
  const dense = effective === "bm25" ? [] : searchDense(idx.dense!, await embedQuery(searchQuery), K_DENSE, allow);

  const info = new Map<number, Candidate>();
  const get = (d: number) => info.get(d) || (info.set(d, { docIndex: d, score: 0 }), info.get(d)!);
  lexical.forEach((h, r) => (get(h.docIndex).bm25 = { score: h.score, rank: r + 1 }));
  dense.forEach((h, r) => (get(h.docIndex).dense = { score: h.score, rank: r + 1 }));

  let candidates: Candidate[];
  if (effective === "bm25") candidates = lexical.map((h) => ({ ...get(h.docIndex), score: h.score }));
  else if (effective === "dense") candidates = dense.map((h) => ({ ...get(h.docIndex), score: h.score }));
  else candidates = rrfFuse([lexical, dense], RRF_RHO).map((f) => ({ ...get(f.docIndex), score: f.score }));
  return { mode: effective, candidates };
}

export async function retrieveEvidence(
  ai: GoogleGenAI,
  question: string,
  selectedSources: string[],
  options: RetrievalOptions = {}
): Promise<RetrievalResult | null> {
  const idx = await loadCorpusIndex();
  if (!idx) return null;
  const requestedMode = options.mode || DEFAULT_RETRIEVAL_MODE;

  // Only madhhabs whose selected portal list actually contains the corpus source
  const allowedDomains = new Set(getPortalsForSelection(selectedSources).map((p) => p.domain));
  const madhhabs = selectedSources.includes("all")
    ? null
    : selectedSources.map((s) => SELECTION_TO_CORPUS_MADHHAB[s]).filter(Boolean);
  if (madhhabs && madhhabs.length === 0) return { searchQuery: "", queryRewrite: { glossary: [], llm: "" }, mode: requestedMode, evidence: [], fatwas: [] };

  const glossary = glossaryTerms(question);
  const llm = options.noLlm || isPlainEnglish(question) ? "" : await llmKeywords(ai, question);
  const searchQuery = [question, ...glossary, llm].filter(Boolean).join(" ");

  const filter = { sources: [...allowedDomains], madhhabs };
  const allow = idx.db.allowFn(filter);
  const { mode, candidates } = await rankCandidates(idx, searchQuery, allow, requestedMode, filter);
  const empty = { searchQuery, queryRewrite: { glossary, llm }, mode, evidence: [], fatwas: [] };
  if (!candidates.length) return empty;

  // Topic terms: the English terms from the glossary / LLM rewrite (or the English question itself),
  // without generic ruling words. A passage is evidence only if it covers the topic.
  // The glossary terms and the LLM keywords are checked as separate topic sets: the LLM often adds
  // extra words ("at home", "permissibility") that a relevant fatwa need not contain, so a passage
  // passes when it covers either set.
  const topicSets = (options.topicFilter === false ? [] : glossary.length || llm ? [glossary.join(" "), llm] : [question])
    .map((s) => [...new Set(tokenize(s))].filter((t) => !GENERIC_TOKENS.has(t) && /^[a-z]/.test(t)))
    .filter((s) => s.length > 0);
  const topicTokens = topicSets.flat();
  const inCorpus = (t: string) => idx.db.df(t) > 0;
  const liveSets = topicSets.filter((s) => s.some(inCorpus));
  const hasTopic = liveSets.length > 0;
  const coversTopic = (chunkTokens: Set<string>) => liveSets.some((s) => topicCoverage(idx, s, chunkTokens) >= MIN_TOPIC_COVERAGE);

  // Evidence gate: a candidate must be strong in at least one list (fusion decides the order only).
  const bestBm25 = Math.max(0, ...candidates.map((c) => c.bm25?.score || 0));
  const bestDense = Math.max(0, ...candidates.map((c) => c.dense?.score || 0));
  const bm25Strong = (c: Candidate) => !!c.bm25 && bestBm25 >= MIN_TOP_SCORE && c.bm25.score >= bestBm25 * RELATIVE_CUTOFF;
  const denseMin = hasTopic ? DENSE_MIN_SIM : DENSE_MIN_SIM_NO_TOPIC;
  const denseStrong = (c: Candidate) => !!c.dense && c.dense.score >= denseMin && c.dense.score >= bestDense - DENSE_MARGIN;

  // Topic words were found but none occurs in the corpus: lexical matches can only be on the generic
  // words, so only a clearly on-topic dense match may count.
  const topicMissing = topicTokens.length > 0 && !hasTopic;
  let eligible: (Candidate & { rerank?: number })[] = candidates.filter((h) => {
    if (topicMissing ? !denseStrong(h) : !bm25Strong(h) && !denseStrong(h)) return false;
    if (!hasTopic) return true;
    const c = idx.chunks[h.docIndex];
    return coversTopic(new Set(tokenize(`${c.title}\n${c.question}\n${c.text}`)));
  });

  // Cross-encoder reranking of the gated candidates (thesis Fig. 3.1, stage 3)
  const rerankKey = options.rerank === undefined ? DEFAULT_RERANK : options.rerank;
  let reranker: RerankModelKey | null = null;
  if (rerankKey && eligible.length > 1) {
    const top = eligible.slice(0, RERANK_TOP_N);
    // The English-only model reads the English rewrite; the multilingual one reads the full q'
    const englishQuery = glossary.length || llm ? [...glossary, llm].join(" ") : question;
    const rq = RERANK_MODELS[rerankKey].multilingual ? searchQuery : englishQuery;
    try {
      const scores = await rerankScores(rerankKey, rq, top.map((h) => `${idx.chunks[h.docIndex].title}\n${idx.chunks[h.docIndex].text}`));
      top.forEach((h, i) => (h.rerank = scores[i]));
      top.sort((a, b) => b.rerank! - a.rerank!);
      const best = top[0].rerank!;
      eligible = top.filter((h) => h.rerank! >= best - RERANK_MARGIN);
      reranker = rerankKey;
    } catch (e: any) {
      console.log(`[retrieval] reranker ${rerankKey} failed, keeping fusion order: ${e?.message || e}`);
    }
  }

  const perFatwa = new Map<string, number>();
  const fatwaOrder: string[] = [];
  const evidence: EvidencePassage[] = [];
  let budget = EVIDENCE_BUDGET_CHARS;
  for (const h of eligible) {
    const c = idx.chunks[h.docIndex];
    const key = `${c.source}:${c.fatwaId}`;
    if (!perFatwa.has(key) && fatwaOrder.length >= MAX_FATWAS) continue;
    if ((perFatwa.get(key) || 0) >= MAX_PASSAGES_PER_FATWA) continue;
    if (c.text.length > budget) continue;
    budget -= c.text.length;
    if (!perFatwa.has(key)) fatwaOrder.push(key);
    perFatwa.set(key, (perFatwa.get(key) || 0) + 1);
    evidence.push({ label: `E${evidence.length + 1}`, chunk: c, score: h.score, bm25: h.bm25, dense: h.dense, rerank: h.rerank });
  }

  const fatwas = fatwaOrder.map((key) => {
    const c = evidence.find((e) => `${e.chunk.source}:${e.chunk.fatwaId}` === key)!.chunk;
    return { url: c.url, title: c.title, madhhab: c.madhhab, institution: c.institution, fatwaId: c.fatwaId, originalSourceUrl: c.originalSourceUrl };
  });
  return { searchQuery, queryRewrite: { glossary, llm }, mode, reranker, evidence, fatwas };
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
