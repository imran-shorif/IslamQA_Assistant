/**
 * Builds a one-page HTML summary of the collected corpus (manifest + clean records + run logs).
 *
 *   npx tsx pipeline/report-pilot.ts   ->  pipeline/data/islamqa.org/pilot-report.html
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "pipeline", "data", "islamqa.org");

const esc = (s: string = "") => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const readJsonl = async (f: string) =>
  (await readFile(path.join(DATA_DIR, f), "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => JSON.parse(l));

async function main() {
  const manifest = await readJsonl("manifest.jsonl");
  const failures = await readJsonl("failures.jsonl");
  const runFiles = (await readdir(DATA_DIR)).filter((f) => f.startsWith("run-")).sort();
  const run = runFiles.length ? JSON.parse(await readFile(path.join(DATA_DIR, runFiles[runFiles.length - 1]), "utf8")) : null;

  const madhhabs = [...new Set(manifest.map((m) => m.madhhab))].sort();
  const topics = [...new Set(manifest.map((m) => m.topic || "—"))].sort();
  const cell = (mad: string, top: string) => manifest.filter((m) => m.madhhab === mad && (m.topic || "—") === top).length;
  const split: Record<string, number> = {};
  for (const m of manifest) split[m.splitMethod] = (split[m.splitMethod] || 0) + 1;
  const withOriginal = manifest.filter((m) => m.originalSourceUrl).length;
  const avgAnswer = manifest.length ? Math.round(manifest.reduce((s, m) => s + m.answerChars, 0) / manifest.length) : 0;

  const chess = [];
  for (const m of manifest.filter((x) => x.topic === "chess")) {
    const rec = JSON.parse(await readFile(path.join(DATA_DIR, "clean", `${m.fatwaId}.json`), "utf8"));
    chess.push(rec);
  }

  const indexByMadhhab = run?.indexByMadhhab || {};
  const html = `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Search Fatwa — IslamQA.org pilot report</title>
<style>
:root{--bg:#f7f6f2;--card:#fff;--ink:#1c1b19;--mute:#6b6760;--line:#e4e1da;--accent:#0f7a55;--warn:#b45309}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 system-ui,"Noto Sans Bengali",sans-serif}
main{max-width:1080px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:28px 0 10px}.sub{color:var(--mute);margin:0 0 18px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
.kpi b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.kpi span{color:var(--mute);font-size:12px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:12px;color:var(--mute);font-weight:600;background:#fbfaf7}td.n{text-align:right;font-variant-numeric:tabular-nums}
a{color:var(--accent)}.tag{display:inline-block;padding:1px 7px;border-radius:99px;background:#eef6f2;color:var(--accent);font-size:11px}
.tag.h{background:#fdf3e7;color:var(--warn)}
.chess{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;margin-bottom:10px}
.chess p{margin:6px 0}.q{color:var(--mute)}
</style></head><body><main>
<h1>Search Fatwa — পাইলট ডেটা সংগ্রহের ফলাফল (IslamQA.org)</h1>
<p class="sub">রান: ${esc(run?.startedAt || "")} · অনুরোধের মাঝে ${run?.config?.delayMs ?? "?"} ms বিরতি · পার্সার: ${esc(manifest[0] ? "islamqa-org-parser/2" : "")}</p>

<div class="kpis">
 <div class="kpi"><b>${(run?.indexSize ?? 0).toLocaleString()}</b><span>sitemap-এ মোট ফতোয়া লিংক</span></div>
 <div class="kpi"><b>${run?.attempted ?? manifest.length + failures.length}</b><span>পাইলটে ডাউনলোড করা পেজ</span></div>
 <div class="kpi"><b>${manifest.length}</b><span>সফলভাবে পার্স (প্রশ্ন + উত্তর)</span></div>
 <div class="kpi"><b>${failures.length}</b><span>ব্যর্থ</span></div>
 <div class="kpi"><b>${run?.collected ?? "?"} → ${manifest.length}</b><span>পার্সার v1 → v2 (একই HTML থেকে)</span></div>
 <div class="kpi"><b>${withOriginal}</b><span>মূল প্রতিষ্ঠানের লিংকসহ</span></div>
</div>

<h2>পুরো আর্কাইভে মাযহাবভিত্তিক ফতোয়া সংখ্যা</h2>
<table><tr>${Object.keys(indexByMadhhab).map((k) => `<th>${esc(k)}</th>`).join("")}</tr>
<tr>${Object.values(indexByMadhhab).map((v: any) => `<td class="n">${Number(v).toLocaleString()}</td>`).join("")}</tr></table>

<h2>পাইলট নমুনা: মাযহাব × বিষয়</h2>
<table><tr><th>বিষয়</th>${madhhabs.map((m) => `<th>${esc(m)}</th>`).join("")}</tr>
${topics.map((t) => `<tr><td>${esc(t)}</td>${madhhabs.map((m) => `<td class="n">${cell(m, t)}</td>`).join("")}</tr>`).join("")}</table>
<p class="sub">প্রশ্ন-উত্তর আলাদা করার পদ্ধতি: ${Object.entries(split).map(([k, v]) => `${k} = ${v}`).join(", ")} · গড় উত্তরের দৈর্ঘ্য ${avgAnswer.toLocaleString()} অক্ষর</p>

<h2>দাবা বিষয়ক সংগৃহীত ফতোয়া</h2>
${chess
  .map(
    (r) => `<div class="chess"><a href="${esc(r.url)}" target="_blank"><b>${esc(r.title)}</b></a>
 <span class="tag">${esc(r.madhhab)}</span> <span class="tag h">${esc(r.institution)}</span>
 <p class="q"><b>প্রশ্ন:</b> ${esc(r.question.slice(0, 260))}${r.question.length > 260 ? "…" : ""}</p>
 <p><b>উত্তরের শুরু:</b> ${esc(r.answer.slice(0, 380))}${r.answer.length > 380 ? "…" : ""}</p>
 ${r.originalSourceUrl ? `<p class="q">মূল উৎস: <a href="${esc(r.originalSourceUrl)}" target="_blank">${esc(r.originalSourceUrl)}</a></p>` : ""}</div>`
  )
  .join("")}

<h2>সব রেকর্ড</h2>
<table><tr><th>#</th><th>শিরোনাম</th><th>মাযহাব</th><th>প্রতিষ্ঠান</th><th>বিষয়</th><th>পদ্ধতি</th><th>উত্তর (অক্ষর)</th></tr>
${manifest
  .map(
    (m) => `<tr><td>${esc(m.fatwaId)}</td><td><a href="${esc(m.url)}" target="_blank">${esc(m.title)}</a></td><td>${esc(m.madhhab)}</td><td>${esc(m.institution)}</td><td>${esc(m.topic || "")}</td><td>${esc(m.splitMethod)}</td><td class="n">${m.answerChars.toLocaleString()}</td></tr>`
  )
  .join("")}</table>
${failures.length ? `<h2>ব্যর্থ</h2><table><tr><th>URL</th><th>কারণ</th></tr>${failures.map((f) => `<tr><td>${esc(f.url || f.fatwaId)}</td><td>${esc(f.reason)}</td></tr>`).join("")}</table>` : ""}
</main></body></html>`;

  const out = path.join(DATA_DIR, "pilot-report.html");
  await writeFile(out, html, "utf8");
  console.log(out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
