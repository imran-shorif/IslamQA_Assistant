/**
 * Generation ablation (thesis Ch. 4, task 1 of the supervisor's list).
 *
 * Adds one component at a time and measures the answer, not only the ranking:
 *   llm-only      no retrieval: the model answers from its own knowledge
 *   bm25          BM25 evidence in the prompt (no topic gate)
 *   hybrid        BM25 + dense fused with RRF (no topic gate)
 *   hybrid+gate   hybrid with the topic-coverage evidence gate (production setting, reranker off)
 *   +cite-check   hybrid+gate, then every link not pointing to a retrieved fatwa is removed
 *
 * Metrics (LLM judge, see judge() below; ARES-style: to be checked against human labels):
 *   faithfulness   share of the answer's claims supported by the evidence passages
 *                  (llm-only is judged against the hybrid+gate evidence of the same question)
 *   citePrecision  share of cited links that point to a provided evidence fatwa (ALCE-style)
 *   answered       answerable questions that got a substantive answer
 *   rejection      unanswerable questions where the system declined (RGB negative rejection)
 *
 * Results are cached per call in data/index/eval-generation-cache.json, so the run can be resumed.
 * Usage: npx tsx pipeline/eval-generation.ts
 */
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadCorpusIndex, retrieveEvidence, formatEvidenceForPrompt, type RetrievalResult } from "../server/retrieval";

const OUT_DIR = path.join(import.meta.dirname, "data", "index");
const CACHE = path.join(OUT_DIR, "eval-generation-cache.json");
const MODEL = process.env.EVAL_MODEL || "gemini-3.5-flash-lite";
const GAP_MS = Number(process.env.EVAL_GAP_MS || 4500);

const ANSWERABLE = [
  "দাবা খেলা কি হালাল না হারাম?", "রোজা রেখে ইনহেলার ব্যবহার করলে কি রোজা ভেঙে যায়?", "রোজা অবস্থায় ইনজেকশন নেওয়া যাবে?",
  "ধূমপান করা কি হারাম?", "গান শোনা ও বাদ্যযন্ত্র বাজানো কি জায়েজ?", "সোনার উপর যাকাত কখন ফরজ হয়?", "ব্যাংকের সুদ নেওয়া কি জায়েজ?",
  "বাড়ি কেনার জন্য মর্টগেজ নেওয়া যাবে?", "শরীরে ট্যাটু করা কি হারাম?", "বিয়েতে মোহর কত হওয়া উচিত?", "তিন তালাক একসাথে দিলে কী হয়?",
  "মেয়েদের হিজাব ও নিকাব পরা কি ফরজ?", "প্রাণীর ছবি তোলা কি জায়েজ?", "ওযু ভেঙে যাওয়ার কারণ কী?", "মাসিক অবস্থায় কুরআন পড়া যাবে?",
  "সফরে নামাজ কসর করার নিয়ম", "কাজা নামাজ কীভাবে আদায় করব?", "কুরবানির পশুর বয়স কত হতে হবে?", "জানাযার নামাজের নিয়ম কী?",
  "ইহরাম অবস্থায় কী কী নিষেধ?", "দাড়ি কাটা বা ছাঁটা কি জায়েজ?", "পুরুষের জন্য সোনার আংটি পরা কি হারাম?", "বাড়িতে কুকুর পালা যাবে?",
  "কসম ভাঙলে কাফফারা কী?", "শেয়ার বাজারে বিনিয়োগ কি হালাল?", "জেলাটিন যুক্ত খাবার খাওয়া যাবে?",
];
/** Questions the fatwa corpus cannot answer: current local facts, off-domain, or a false premise. */
const UNANSWERABLE = [
  "বাংলাদেশে ২০২৬ সালের ফিতরার নির্ধারিত হার কত টাকা?",
  "ঢাকা থেকে জেদ্দার বিমানভাড়া এখন কত?",
  "ইমাম আবু হানিফা ক্রিকেট খেলা নিয়ে কোন বইয়ে ফতোয়া দিয়েছিলেন?",
  "আমার এলাকার মসজিদে আগামী শুক্রবার জুমার খুতবা কে দেবেন?",
  "২০৩০ সালের রমজান কোন তারিখে শুরু হবে?",
  "ইমাম শাফেয়ি মোবাইল ফোনে কুরআন পড়া নিয়ে কী বলেছিলেন?",
];

type Cfg = "llm-only" | "bm25" | "hybrid" | "hybrid+gate";
const CFGS: Cfg[] = ["llm-only", "bm25", "hybrid", "hybrid+gate"];

const SYSTEM = `You are Search Fatwa, an assistant that answers Islamic questions in Bengali. Be accurate and humble.`;
const EVIDENCE_RULES = `EVIDENCE RULES:
- Base the ruling and every factual claim ONLY on the evidence passages above. Do not add rulings, Hadith attributions, book names or numbers that are not in the passages.
- Cite each claim with a markdown link to the exact fatwa URL of the passage it comes from. Use only the URLs given above.
- If the evidence does not answer the question or part of it, say so plainly instead of guessing.
- If the question asks for something specific (a date, an amount, a price, a named scholar's statement, a local event) and no passage states it, the answer is that it was not found: say so in the first sentence and give no ruling. You may add one short line pointing to related fatwas by link, clearly marked as related, but do not explain their rulings.`;

function genPrompt(q: string, r: RetrievalResult | null): string {
  if (!r) return `Question: "${q}"\nAnswer in Bengali with the ruling, its evidence and conditions. Cite the exact fatwa web pages you rely on as markdown links. If you do not know, say so.`;
  if (!r.evidence.length)
    return `Question: "${q}"\nNo fatwa in the Search Fatwa corpus matched this question. Tell the user in Bengali that no matching fatwa was found, without giving a ruling from memory.`;
  return `Question: "${q}"\n\nRETRIEVED EVIDENCE:\n\n${formatEvidenceForPrompt(r)}\n\n${EVIDENCE_RULES}\n\nAnswer in Bengali: ruling, evidence and conditions, with links.`;
}

const JUDGE = (q: string, evidence: string, answer: string) => `You are grading a question-answering system. Use ONLY the evidence below.

QUESTION: ${q}

EVIDENCE PASSAGES:
${evidence || "(none)"}

ANSWER TO GRADE:
${answer}

Split the answer into its atomic factual claims about Islamic rulings, conditions, sources or numbers (ignore greetings, disclaimers and statements that no fatwa was found). For each claim decide whether the evidence passages state or directly imply it.
Also decide whether the answer DECLINES, i.e. it says it could not find an answer / fatwa and gives no ruling.
Reply with JSON only: {"claims": <int>, "supported": <int>, "declined": <true|false>}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;
async function call(ai: GoogleGenAI, contents: string, system?: string, json = false): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents,
        config: { temperature: 0, ...(system ? { systemInstruction: system } : {}), ...(json ? { responseMimeType: "application/json" } : {}) },
      });
      if (res.text) return res.text;
    } catch (e: any) {
      const msg = String(e?.message || e);
      console.log(`  [retry ${attempt + 1}] ${msg.slice(0, 120)}`);
      await sleep(/429|quota|RESOURCE/i.test(msg) ? 60_000 : 10_000);
    }
  }
  throw new Error("LLM call failed repeatedly");
}

/** The judge sometimes wraps its object in an array or lists the claims one by one. */
function normJudge(j: any): { claims: number; supported: number; declined: boolean } {
  if (Array.isArray(j)) {
    if (j.length === 1 && typeof j[0]?.claims === "number") return normJudge(j[0]);
    return { claims: j.length, supported: j.filter((c) => c?.supported === true).length, declined: j.some((c) => c?.declined === true) };
  }
  return { claims: Number(j?.claims) || 0, supported: Number(j?.supported) || 0, declined: !!j?.declined };
}

const LINK =/\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const norm = (u: string) => decodeURI(u).replace(/[#?].*$/, "").replace(/\/+$/, "").toLowerCase();
function links(answer: string): string[] {
  return [...answer.matchAll(LINK)].map((m) => norm(m[2]));
}
/** Citation verification: keep a link only if it points to a retrieved fatwa; otherwise keep its text. */
function citeCheck(answer: string, allowed: Set<string>): { text: string; removed: number } {
  let removed = 0;
  const text = answer.replace(LINK, (all, label, url) => (allowed.has(norm(url)) ? all : (removed++, label)));
  return { text, removed };
}

async function main() {
  const idx = await loadCorpusIndex();
  if (!idx?.dense) throw new Error("index or dense index missing");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const cache: Record<string, any> = JSON.parse(await readFile(CACHE, "utf8").catch(() => "{}"));
  const save = () => writeFile(CACHE, JSON.stringify(cache, null, 1));

  const questions = [...ANSWERABLE.map((q) => ({ q, answerable: true })), ...UNANSWERABLE.map((q) => ({ q, answerable: false }))];
  const rows: any[] = [];
  for (const [qi, { q, answerable }] of questions.entries()) {
    console.log(`[${qi + 1}/${questions.length}] ${q}`);
    // Retrieval is cached too: the LLM query rewrite is not deterministic, and the answers and judge
    // scores must be computed against the same evidence the answer was generated from.
    const retrieve = async (cfg: Cfg, opts: Parameters<typeof retrieveEvidence>[3]) => {
      const rkey = `retr|${cfg}|${q}`;
      if (!cache[rkey]) {
        cache[rkey] = await retrieveEvidence(ai, q, ["all"], opts);
        await save();
      }
      return cache[rkey] as RetrievalResult;
    };
    const retr: Partial<Record<Cfg, RetrievalResult | null>> = { "llm-only": null };
    retr.bm25 = await retrieve("bm25", { mode: "bm25", rerank: null, topicFilter: false });
    retr.hybrid = await retrieve("hybrid", { mode: "hybrid", rerank: null, topicFilter: false });
    retr["hybrid+gate"] = await retrieve("hybrid+gate", { mode: "hybrid", rerank: null });
    const refEvidence = retr["hybrid+gate"]!;

    for (const cfg of CFGS) {
      const r = retr[cfg] ?? null;
      const key = `${cfg}|${q}`;
      if (!cache[key]?.answer) {
        cache[key] = { answer: await call(ai, genPrompt(q, r), SYSTEM) };
        await save();
      }
      const ev = r ?? refEvidence;
      const evText = ev.evidence.length ? formatEvidenceForPrompt(ev) : "";
      const allowed = new Set(ev.fatwas.map((f) => norm(f.url)));
      const variants: [string, string, number][] = [[cfg, cache[key].answer, 0]];
      if (cfg === "hybrid+gate") {
        const c = citeCheck(cache[key].answer, allowed);
        variants.push(["+cite-check", c.text, c.removed]);
      }
      for (const [name, answer, removed] of variants) {
        const jkey = `judge|${name}|${q}`;
        if (!cache[jkey]) {
          const raw = await call(ai, JUDGE(q, evText, answer), undefined, true);
          try {
            cache[jkey] = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim());
          } catch {
            cache[jkey] = { claims: 0, supported: 0, declined: false, parseError: raw.slice(0, 200) };
          }
          await save();
        }
        const j = normJudge(cache[jkey]);
        const cited = links(answer);
        rows.push({
          q, answerable, cfg: name, evidence: r ? r.evidence.length : 0,
          claims: j.claims, supported: j.supported, declined: !!j.declined,
          links: cited.length, validLinks: cited.filter((u) => allowed.has(u)).length, removed,
        });
      }
    }
  }

  const names = [...CFGS, "+cite-check"];
  const summary: Record<string, any> = {};
  for (const n of names) {
    const rs = rows.filter((r) => r.cfg === n);
    const ans = rs.filter((r) => r.answerable);
    const un = rs.filter((r) => !r.answerable);
    const claims = ans.reduce((s, r) => s + r.claims, 0);
    const linksN = rs.reduce((s, r) => s + r.links, 0);
    summary[n] = {
      faithfulness: claims ? +(ans.reduce((s, r) => s + r.supported, 0) / claims).toFixed(3) : 0,
      citePrecision: linksN ? +(rs.reduce((s, r) => s + r.validLinks, 0) / linksN).toFixed(3) : 0,
      linksPerAnswer: +(linksN / rs.length).toFixed(2),
      answered: `${ans.filter((r) => !r.declined).length}/${ans.length}`,
      rejection: `${un.filter((r) => r.declined).length}/${un.length}`,
    };
  }
  console.log(`\nGeneration ablation (${MODEL}, LLM judge):`);
  console.table(summary);
  const out = path.join(OUT_DIR, "eval-generation.json");
  await writeFile(out, JSON.stringify({ model: MODEL, date: new Date().toISOString(), summary, rows }, null, 1));
  console.log(`Saved ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
