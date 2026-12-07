/**
 * Re-parses saved raw pages that the collector marked as unparsed (no refetch).
 *   npx tsx pipeline/reparse-site.ts <site>
 * Run only when that site's collector is not running (it rewrites manifest.jsonl).
 */
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { sha256 } from "./lib/islamqaOrg";
import { SITES, SITES_PARSER_VERSION } from "./lib/sites";

const site = process.argv[2];
const conf = SITES[site];
const DIR = path.join(process.cwd(), "pipeline", "data", site);

async function main() {
  const lines = (await readFile(path.join(DIR, "manifest.jsonl"), "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const urls = new Map((await readFile(path.join(DIR, "fatwa-urls.jsonl"), "utf8")).split("\n").filter(Boolean).map((l) => [JSON.parse(l).id, JSON.parse(l)]));
  let fixed = 0, still = 0;
  // keep the last manifest line per id
  const byId = new Map<string, any>();
  for (const m of lines) byId.set(m.id, m);
  for (const m of byId.values()) {
    if (m.ok || m.status !== 200 || !urls.has(m.id)) continue;
    const rawFile = path.join(DIR, "raw", `${m.key}.html.gz`);
    if (!existsSync(rawFile)) { still++; continue; }
    const html = gunzipSync(await readFile(rawFile)).toString("utf8");
    const p = conf.parse(html, m.url);
    if (!p || !p.answer.trim()) { still++; continue; }
    const rec = {
      source: site, url: m.url, canonicalUrl: m.url, madhhab: conf.madhhab, institution: conf.institution,
      fatwaId: m.id, title: p.title, question: p.question, answer: p.answer, scholars: p.scholars,
      publishedAt: p.publishedAt, language: p.language, splitMethod: p.splitMethod, fetchedAt: m.fetchedAt,
      rawSha256: sha256(html), cleanSha256: sha256(p.question + "\n" + p.answer), parserVersion: SITES_PARSER_VERSION,
    };
    await writeFile(path.join(DIR, "clean", `${m.key}.json`), JSON.stringify(rec, null, 1), "utf8");
    m.ok = true;
    fixed++;
  }
  await writeFile(path.join(DIR, "manifest.jsonl"), [...byId.values()].map((m) => JSON.stringify(m)).join("\n") + "\n", "utf8");
  console.log(`${site}: ${fixed} re-parsed, ${still} still unparsed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
