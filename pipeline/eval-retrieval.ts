/**
 * Quick retrieval comparison: BM25 vs dense vs hybrid (RRF) — a development check toward RQ1,
 * NOT the final thesis evaluation (that needs human relevance labels).
 *
 *   npx tsx pipeline/eval-retrieval.ts [--llm]
 *
 * Silver labels (full multi-portal corpus): a fatwa is relevant when the query's topic keywords
 * (lib/topics.ts, the same lists used to sample the pilot) occur in its English title or URL slug.
 * Only English fatwas can be judged this way, so the lists are scored as "condensed lists"
 * (Sakai 2007): unjudged fatwas (Urdu, Arabic and other non-English records) are removed from the
 * ranking before P@5 / MRR@10 / evidence precision are computed, and the share of judged fatwas in
 * each top 10 is reported. Keyword topics are incomplete (a relevant fatwa with an unusual title
 * counts as "not relevant"), so absolute numbers are a lower bound; the comparison between modes is
 * what matters here.
 *
 * Metrics per mode, over Bengali / Banglish queries (LLM rewrite off unless --llm):
 *   P@5, MRR@10 (fatwa level, ranking before the evidence gate)
 *   evidence precision (share of gated evidence fatwas on topic) and "answered" (queries with ≥1 evidence)
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";
import { loadCorpusIndex, rankCandidates, retrieveEvidence, glossaryTerms, type RetrievalMode } from "../server/retrieval";
import { rerankScores, RERANK_MODELS, type RerankModelKey } from "./lib/rerank";
import { topicsOf } from "./lib/topics";
import type { ChunkRecord } from "./lib/chunker";

/** English records can be labelled from their title/slug; others stay unjudged. */
const ENGLISH_SOURCES = new Set(["islamqa.org", "shafifiqh.org", "malikimadhab.org"]);
const isEnglish = (c: ChunkRecord) => ENGLISH_SOURCES.has(c.source) || /^en-/.test(c.fatwaId);
const fatwaKey = (c: { url: string }) => c.url;
const labelOf = (c: ChunkRecord) => topicsOf(`${c.title} ${decodeURIComponent(c.url).split("/").filter(Boolean).pop() || ""}`);

const QUERIES: { q: string; topic: string | string[] }[] = [
  { q: "দাবা খেলা কি হালাল না হারাম?", topic: "chess" },
  { q: "daba khela ki jayez?", topic: "chess" },
  { q: "রোজা রেখে ইনহেলার ব্যবহার করলে কি রোজা ভেঙে যায়?", topic: ["medicine", "fasting"] },
  { q: "রোজা অবস্থায় ইনজেকশন নেওয়া যাবে?", topic: ["medicine", "fasting"] },
  { q: "ধূমপান করা কি হারাম?", topic: "smoking" },
  { q: "সিগারেটের দোকানের আয় কি হালাল?", topic: "smoking" },
  { q: "গান শোনা ও বাদ্যযন্ত্র বাজানো কি জায়েজ?", topic: "music" },
  { q: "gaan shona ki haram?", topic: "music" },
  { q: "সোনার উপর যাকাত কখন ফরজ হয়?", topic: "zakat" },
  { q: "ব্যাংকের সুদ নেওয়া কি জায়েজ?", topic: "interest" },
  { q: "বাড়ি কেনার জন্য মর্টগেজ নেওয়া যাবে?", topic: "interest" },
  { q: "শরীরে ট্যাটু করা কি হারাম?", topic: "tattoo" },
  { q: "বিয়েতে মোহর কত হওয়া উচিত?", topic: "marriage" },
  { q: "তিন তালাক একসাথে দিলে কী হয়?", topic: "divorce" },
  { q: "মেয়েদের হিজাব ও নিকাব পরা কি ফরজ?", topic: "hijab" },
  { q: "প্রাণীর ছবি তোলা কি জায়েজ?", topic: "pictures" },
  { q: "ওযু ভেঙে যাওয়ার কারণ কী?", topic: "wudu" },
  { q: "ফরজ গোসলের নিয়ম কী?", topic: "wudu" },
  { q: "মাসিক অবস্থায় কুরআন পড়া যাবে?", topic: "menstruation" },
  { q: "সফরে নামাজ কসর করার নিয়ম", topic: "travel" },
  { q: "কাজা নামাজ কীভাবে আদায় করব?", topic: "qada" },
  { q: "কুরবানির পশুর বয়স কত হতে হবে?", topic: "qurbani" },
  { q: "জানাযার নামাজের নিয়ম কী?", topic: "funeral" },
  { q: "ইহরাম অবস্থায় কী কী নিষেধ?", topic: "hajj" },
  { q: "মিরাস বা উত্তরাধিকার সম্পত্তি কীভাবে ভাগ হবে?", topic: "inheritance" },
  { q: "দাড়ি কাটা বা ছাঁটা কি জায়েজ?", topic: "beard" },
  { q: "পুরুষের জন্য সোনার আংটি পরা কি হারাম?", topic: "dress" },
  { q: "বাড়িতে কুকুর পালা যাবে?", topic: "animals" },
  { q: "কসম ভাঙলে কাফফারা কী?", topic: "oaths" },
  { q: "জুমার নামাজ মিস করলে কী করতে হবে?", topic: "mosque" },
  { q: "শেয়ার বাজারে বিনিয়োগ কি হালাল?", topic: "trade" },
  { q: "জেলাটিন যুক্ত খাবার খাওয়া যাবে?", topic: "food" },
];

type Config = { name: string; mode: RetrievalMode; rerank: RerankModelKey | null };
const CONFIGS: Config[] = [
  { name: "bm25", mode: "bm25", rerank: null },
  { name: "dense", mode: "dense", rerank: null },
  { name: "hybrid", mode: "hybrid", rerank: null },
  { name: "hybrid+minilm", mode: "hybrid", rerank: "minilm" },
  ...(process.argv.includes("--bge") ? [{ name: "hybrid+bge-m3", mode: "hybrid" as RetrievalMode, rerank: "bge-m3" as RerankModelKey }] : []),
];
const MODES = CONFIGS.map((c) => c.name);

async function main() {
  const useLlm = process.argv.includes("--llm");
  const idx = await loadCorpusIndex();
  if (!idx) throw new Error("index missing");
  if (!idx.dense) throw new Error("dense index missing or stale: run pipeline/build-dense.ts");
  const ai = useLlm ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : ({} as GoogleGenAI);
  const all = () => true;

  const rows: any[] = [];
  const totals: Record<string, { p5: number; mrr: number; evOn: number; evAll: number; answered: number; judged: number }> = {};
  for (const mode of MODES) totals[mode] = { p5: 0, mrr: 0, evOn: 0, evAll: 0, answered: 0, judged: 0 };

  for (const { q, topic } of QUERIES) {
    const gloss = glossaryTerms(q);
    const searchQuery = [q, ...gloss].join(" ");
    const row: any = { q, topic };
    for (const cfg of CONFIGS) {
      const mode = cfg.name;
      let { candidates } = await rankCandidates(idx, searchQuery, all, cfg.mode);
      if (cfg.rerank) {
        const top = candidates.slice(0, 20);
        const rq = RERANK_MODELS[cfg.rerank].multilingual ? searchQuery : gloss.length ? gloss.join(" ") : q;
        const s = await rerankScores(cfg.rerank, rq, top.map((c) => `${idx.chunks[c.docIndex].title}\n${idx.chunks[c.docIndex].text}`));
        candidates = top.map((c, i) => ({ ...c, score: s[i] })).sort((a, b) => b.score - a.score);
      }
      // fatwa-level ranking: first occurrence of each fatwa
      // then the condensed (judged-only) list
      const seen = new Set<string>();
      const fatwaRank: ChunkRecord[] = [];
      for (const c of candidates) {
        const ch = idx.chunks[c.docIndex];
        if (!seen.has(fatwaKey(ch))) (seen.add(fatwaKey(ch)), fatwaRank.push(ch));
      }
      const topics = ([] as string[]).concat(topic);
      const rel = (c: ChunkRecord) => labelOf(c).some((t) => topics.includes(t));
      const judged = fatwaRank.filter(isEnglish);
      totals[mode].judged += fatwaRank.slice(0, 10).filter(isEnglish).length / Math.max(1, Math.min(10, fatwaRank.length));
      const p5 = judged.slice(0, 5).filter(rel).length / 5;
      const first = judged.slice(0, 10).findIndex(rel);
      const mrr = first >= 0 ? 1 / (first + 1) : 0;

      const r = await retrieveEvidence(ai, q, ["all"], { mode: cfg.mode, rerank: cfg.rerank, noLlm: !useLlm });
      const evAll = (r?.fatwas || []).map((f) => ({ ...f, source: new URL(f.url).hostname.replace(/^www\./, "") }) as unknown as ChunkRecord);
      const ev = evAll.filter(isEnglish);
      const evOn = ev.filter(rel).length;
      totals[mode].p5 += p5;
      totals[mode].mrr += mrr;
      totals[mode].evOn += evOn;
      totals[mode].evAll += ev.length;
      totals[mode].answered += ev.length > 0 ? 1 : 0;
      row[mode] = { p5, mrr: Number(mrr.toFixed(3)), evidence: `${evOn}/${ev.length}`, top: evAll.slice(0, 3).map((f) => `${f.source}: ${f.title.slice(0, 50)}`) };
    }
    rows.push(row);
    console.log(
      `${q.padEnd(48).slice(0, 48)} ${String(topic).padEnd(16)} ` +
        MODES.map((m) => `${m} ${row[m].p5.toFixed(1)}/${row[m].evidence}`).join(" | ")
    );
  }

  const n = QUERIES.length;
  const summary = Object.fromEntries(
    MODES.map((m) => [
      m,
      {
        "P@5": Number((totals[m].p5 / n).toFixed(3)),
        "MRR@10": Number((totals[m].mrr / n).toFixed(3)),
        evidencePrecision: Number((totals[m].evOn / Math.max(1, totals[m].evAll)).toFixed(3)),
        answered: `${totals[m].answered}/${n}`,
        judgedTop10: Number((totals[m].judged / n).toFixed(3)),
      },
    ])
  );
  console.log("\nSummary (silver labels from title/slug topics, condensed judged-only lists; LLM rewrite " + (useLlm ? "on" : "off") + "):");
  console.table(summary);
  const out = path.join(process.cwd(), "pipeline", "data", "index", `eval-retrieval-${useLlm ? "llm" : "nollm"}.json`);
  await writeFile(out, JSON.stringify({ at: new Date().toISOString(), useLlm, summary, rows }, null, 2), "utf8");
  console.log(`Saved ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
