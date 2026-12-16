/**
 * Builds the answer set for the expert assessment (thesis Chapter 5, pipeline/eval/instruments.md).
 *
 * For each of the 50 taxonomy questions it produces two answers:
 *   llm-only  the LLM answers from memory, no retrieval
 *   full      the full pipeline: hybrid retrieval + evidence gate + citation check
 * The two answers are shown to the scholars as "Answer A" and "Answer B" in a seeded random order,
 * so they cannot tell which system wrote which. The key is written to a separate file.
 *
 * Outputs (pipeline/eval/expert-set/):
 *   expert-sheet.md   the blind sheet for the scholars
 *   expert-sheet.csv  the same, for Google Sheets / Forms (one row per question)
 *   key.json          which of A/B is which system (keep away from the raters)
 * Answers are cached in pipeline/data/index/expert-set-cache.json, so the run can be resumed.
 * Usage: npx tsx pipeline/eval-expert-set.ts
 */
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadCorpusIndex, retrieveEvidence, formatEvidenceForPrompt, type RetrievalResult } from "../server/retrieval";

const ROOT = path.resolve(import.meta.dirname);
const CACHE = path.join(ROOT, "data", "index", "expert-set-cache.json");
const OUT = path.join(ROOT, "eval", "expert-set");
const MODEL = process.env.EVAL_MODEL || "gemini-3.5-flash-lite";
const GAP_MS = 4500;

const SYSTEM = `You are Search Fatwa, an assistant that answers Islamic questions in Bengali. Be accurate and humble.`;
const EVIDENCE_RULES = `EVIDENCE RULES:
- Base the ruling and every factual claim ONLY on the evidence passages above. Do not add rulings, Hadith attributions, book names or numbers that are not in the passages.
- Cite each claim with a markdown link to the exact fatwa URL of the passage it comes from. Use only the URLs given above.
- Present each school's position from the fatwas of that school (the madhhab is shown on each passage).
- If the evidence does not answer the question or part of it, say so plainly instead of guessing.
- If the question asks for something specific (a date, an amount, a price, a named scholar's statement, a local event) and no passage states it, the answer is that it was not found: say so in the first sentence and give no ruling. You may add one short line pointing to related fatwas by link, clearly marked as related, but do not explain their rulings.`;

function genPrompt(q: string, r: RetrievalResult | null): string {
  if (!r) return `Question: "${q}"\nAnswer in Bengali with the ruling, its evidence and conditions. Cite the exact fatwa web pages you rely on as markdown links. If you do not know, say so.`;
  if (!r.evidence.length)
    return `Question: "${q}"\nNo fatwa in the Search Fatwa corpus matched this question. Tell the user in Bengali that no matching fatwa was found, without giving a ruling from memory.`;
  return `Question: "${q}"\n\nRETRIEVED EVIDENCE:\n\n${formatEvidenceForPrompt(r)}\n\n${EVIDENCE_RULES}\n\nAnswer in Bengali: ruling, evidence and conditions, with links.`;
}

const LINK = /\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const safeDecode = (u: string) => {
  try {
    return decodeURI(u);
  } catch {
    return u; // a link the model invented may be malformed
  }
};
const norm = (u: string) => safeDecode(u).replace(/[#?].*$/, "").replace(/\/+$/, "").toLowerCase();
const citeCheck = (answer: string, allowed: Set<string>) => answer.replace(LINK, (all, label, url) => (allowed.has(norm(url)) ? all : label));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;
async function call(ai: GoogleGenAI, contents: string): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await ai.models.generateContent({ model: MODEL, contents, config: { temperature: 0, systemInstruction: SYSTEM } });
      if (res.text) return res.text;
    } catch (e: any) {
      const msg = String(e?.message || e);
      console.log(`  [retry ${attempt + 1}] ${msg.slice(0, 120)}`);
      await sleep(/429|quota|RESOURCE/i.test(msg) ? 60_000 : 10_000);
    }
  }
  throw new Error("Gemini call failed 8 times");
}

/**
 * Puts both systems' citations in one plain format: "[n]" in the text and a numbered source list below.
 * The full pipeline cites as [E3] or as markdown links and the LLM as markdown links; left as they are,
 * the style alone would tell the rater which system wrote the answer, and a bare [E3] cannot be opened.
 */
function present(answer: string, r: RetrievalResult | null): string {
  const sources: string[] = [];
  const cite = (url: string) => {
    let i = sources.findIndex((u) => norm(u) === norm(url));
    if (i < 0) i = sources.push(url) - 1;
    return `[${i + 1}]`;
  };
  let t = answer.replace(LINK, (_all, label, url) => (/^\s*E\d+\s*$/.test(label) ? cite(url) : `${label} ${cite(url)}`));
  if (r) {
    const byLabel = new Map(r.evidence.map((e) => [e.label, e.chunk.url]));
    const one = (l: string) => (byLabel.has(l) ? cite(byLabel.get(l)!) : "");
    t = t
      .replace(/\[+\s*(E\d+(?:\s*[,|]\s*E\d+)*)\s*\]+/g, (_all, g: string) => g.split(/[,|]/).map((l) => one(l.trim())).join(""))
      .replace(/\bE\d+\b/g, (l) => one(l));
  }
  t = t.replace(/\(((?:\[\d+\][,;\s]*)+)\)/g, "$1").replace(/\*\*/g, "").replace(/^#{1,6}\s+/gm, "").replace(/^(\s*)[*-]\s+/gm, "$1• ").replace(/^\s*(---+|\*\*\*+)\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  return `${t}\n\nউৎস:\n${sources.length ? sources.map((u, i) => `[${i + 1}] ${u}`).join("\n") : "(কোনো লিংক দেওয়া হয়নি)"}`;
}

/** Deterministic coin flip per question (FNV-1a hash), so the A/B order is stable across runs. */
function flip(s: string): boolean {
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193);
  return (h >>> 0) % 2 === 0;
}

const csvCell = (s: string) => `"${s.replace(/"/g, '""')}"`;

async function main() {
  const taxonomy = JSON.parse(await readFile(path.join(ROOT, "eval", "taxonomy.json"), "utf8"));
  const idx = await loadCorpusIndex();
  if (!idx?.dense) throw new Error("index or dense index missing");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const cache: Record<string, any> = JSON.parse(await readFile(CACHE, "utf8").catch(() => "{}"));
  const save = () => writeFile(CACHE, JSON.stringify(cache, null, 1));

  const items: { id: string; cat: any; q: string }[] = [];
  for (const cat of taxonomy.categories) cat.questions.forEach((q: string, i: number) => items.push({ id: `${cat.id}-${i + 1}`, cat, q }));

  const md: string[] = ["# Search Fatwa — বিশেষজ্ঞ মূল্যায়ন পত্র", "", "প্রতিটি প্রশ্নের দুটি উত্তর (A ও B) দেওয়া আছে। কোন উত্তর কোন পদ্ধতিতে তৈরি তা জানানো হয়নি। রেটিং নির্দেশিকা: pipeline/eval/instruments.md (C1–C6)।", ""];
  const csv: string[] = [["id", "category", "question", "answer_A", "answer_B"].map(csvCell).join(",")];
  const rows: { id: string; category: string; question: string; A: string; B: string; full: string }[] = [];
  const key: Record<string, { A: string; B: string; evidence: number }> = {};

  for (const [i, { id, cat, q }] of items.entries()) {
    console.log(`[${i + 1}/${items.length}] ${q}`);
    const rkey = `retr|${q}`;
    if (!cache[rkey]) {
      cache[rkey] = await retrieveEvidence(ai, q, ["all"], { mode: "hybrid", rerank: null });
      await save();
    }
    const r = cache[rkey] as RetrievalResult;
    for (const sys of ["llm-only", "full"] as const) {
      const k = `${sys}|${q}`;
      if (!cache[k]) {
        cache[k] = await call(ai, genPrompt(q, sys === "full" ? r : null));
        await save();
      }
    }
    const full = present(citeCheck(cache[`full|${q}`], new Set(r.evidence.map((e) => norm(e.chunk.url)))), r);
    const llm = present(cache[`llm-only|${q}`], null);
    const aIsFull = flip(id);
    const [A, B] = aIsFull ? [full, llm] : [llm, full];
    key[id] = { A: aIsFull ? "full" : "llm-only", B: aIsFull ? "llm-only" : "full", evidence: r.evidence.length };
    md.push(`## ${id} · ${cat.bn}`, "", `**প্রশ্ন:** ${q}`, "", "### উত্তর A", "", A.trim(), "", "### উত্তর B", "", B.trim(), "", "---", "");
    rows.push({ id, category: cat.bn, question: q, A, B, full });
    csv.push([id, cat.bn, q, A.trim(), B.trim()].map(csvCell).join(","));
  }

  await mkdir(OUT, { recursive: true });
  await writeFile(path.join(OUT, "expert-sheet.md"), md.join("\n"));
  await writeFile(path.join(OUT, "expert-sheet.csv"), "﻿" + csv.join("\n"));
  await writeFile(path.join(OUT, "key.json"), JSON.stringify(key, null, 1));
  // For building the rating sheets and the survey form; `full` reveals the key, so it stays out of git.
  await writeFile(path.join(ROOT, "data", "index", "expert-set.json"), JSON.stringify(rows, null, 1));
  const noEv = Object.values(key).filter((k) => !k.evidence).length;
  console.log(`done: ${items.length} questions, ${noEv} without evidence; A=full in ${Object.values(key).filter((k) => k.A === "full").length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
