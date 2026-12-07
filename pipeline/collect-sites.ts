/**
 * Polite, resumable collector for the approved base portals (see lib/sites.ts).
 *
 *   npx tsx pipeline/collect-sites.ts <site> [--delay 3000] [--limit N]
 *
 * Needs pipeline/data/<site>/sitemap-urls.jsonl from survey-sitemaps.ts. Writes:
 *   fatwa-urls.jsonl   the selected fatwa pages (built once)
 *   raw/<key>.html.gz  page as fetched (gzip), kept apart from the cleaned text
 *   clean/<key>.json   cleaned record (same shape as the IslamQA.org pilot)
 *   manifest.jsonl     one line per finished URL (ok or parse failure); used to resume
 *   failures.jsonl     network/HTTP failures (retried on the next run)
 * Stops at once on HTTP 403 or 429, and after 20 network errors in a row.
 */
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { politeFetch, sha256, sleep } from "./lib/islamqaOrg";
import { SITES, SITES_PARSER_VERSION } from "./lib/sites";

const args = process.argv.slice(2);
const opt = (k: string, d: number) => (args.includes(k) ? Number(args[args.indexOf(k) + 1]) : d);
const DELAY = opt("--delay", 3000);
const LIMIT = opt("--limit", Infinity);
const site = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"))!;
const conf = SITES[site];
if (!conf) throw new Error(`unknown site ${site}; one of ${Object.keys(SITES).join(", ")}`);

const DIR = path.join(process.cwd(), "pipeline", "data", site);
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${site} ${m}`);
const fileKey = (id: string) => (/^[\w.-]{1,80}$/.test(id) ? id : `${id.replace(/[^\w-]/g, "").slice(0, 40)}-${sha256(id).slice(0, 12)}`);
const readJsonl = async (f: string) =>
  existsSync(f) ? (await readFile(f, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

async function fatwaUrls(): Promise<{ id: string; url: string; lastmod?: string }[]> {
  const out = path.join(DIR, "fatwa-urls.jsonl");
  if (existsSync(out)) return readJsonl(out);
  const listed: { url: string; lastmod?: string }[] = await readJsonl(path.join(DIR, "sitemap-urls.jsonl"));
  const all = [...listed];
  for (const sm of listed.filter((u) => conf.nestedSitemap?.(u.url))) {
    await sleep(DELAY);
    const r = await politeFetch(sm.url, 60000);
    if (r.status !== 200) throw new Error(`${sm.url} -> HTTP ${r.status}`);
    for (const m of r.body.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = m[1].match(/<loc>([\s\S]*?)<\/loc>/i)?.[1].trim();
      if (loc) all.push({ url: loc.replace(/&amp;/g, "&"), lastmod: m[1].match(/<lastmod>([^<]*)/)?.[1] });
    }
    log(`expanded ${sm.url}: ${all.length} urls so far`);
  }
  const seen = new Set<string>();
  const sel = all.flatMap((u) => {
    const id = conf.select(u.url);
    if (!id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, url: u.url, lastmod: u.lastmod }];
  });
  await writeFile(out, sel.map((s) => JSON.stringify(s)).join("\n") + "\n", "utf8");
  return sel;
}

async function main() {
  for (const d of ["raw", "clean"]) await mkdir(path.join(DIR, d), { recursive: true });
  const urls = await fatwaUrls();
  const done = new Set((await readJsonl(path.join(DIR, "manifest.jsonl"))).map((m: any) => m.id));
  const todo = urls.filter((u) => !done.has(u.id)).slice(0, LIMIT);
  log(`${urls.length} fatwa pages listed, ${done.size} done, ${todo.length} to fetch (delay ${DELAY} ms)`);
  let netErrors = 0, ok = 0, parseFail = 0;
  for (const [i, u] of todo.entries()) {
    await sleep(DELAY);
    let res;
    try {
      res = await politeFetch(new URL(u.url).href, 30000);
      netErrors = 0;
    } catch (e: any) {
      await appendFile(path.join(DIR, "failures.jsonl"), JSON.stringify({ id: u.id, url: u.url, error: e.message, at: new Date().toISOString() }) + "\n");
      // Connection lost: back off (1 min, 2 min … up to 10 min) instead of hammering; give up after ~8 hours
      if (++netErrors >= 60) { log("60 network errors in a row, stopping"); break; }
      if (netErrors >= 3) {
        const wait = Math.min(60000 * (netErrors - 2), 600000);
        log(`network error #${netErrors}, waiting ${wait / 60000} min`);
        await sleep(wait);
      }
      continue;
    }
    if (res.status === 403 || res.status === 429) {
      log(`HTTP ${res.status} at ${u.url}: stopping as the site asked`);
      await appendFile(path.join(DIR, "failures.jsonl"), JSON.stringify({ id: u.id, url: u.url, status: res.status, at: new Date().toISOString() }) + "\n");
      process.exitCode = 2;
      break;
    }
    const key = fileKey(u.id);
    const fetchedAt = new Date().toISOString();
    if (res.status !== 200) {
      await appendFile(path.join(DIR, "manifest.jsonl"), JSON.stringify({ id: u.id, key, url: u.url, status: res.status, ok: false, fetchedAt }) + "\n");
      continue;
    }
    await writeFile(path.join(DIR, "raw", `${key}.html.gz`), gzipSync(res.body));
    const p = conf.parse(res.body, res.finalUrl);
    const good = !!p && p.answer.trim().length > 0;
    if (good) {
      const rec = {
        source: site, url: u.url, canonicalUrl: res.finalUrl, madhhab: conf.madhhab, institution: conf.institution,
        fatwaId: u.id, title: p!.title, question: p!.question, answer: p!.answer, scholars: p!.scholars,
        publishedAt: p!.publishedAt, language: p!.language, splitMethod: p!.splitMethod, fetchedAt,
        rawSha256: sha256(res.body), cleanSha256: sha256(p!.question + "\n" + p!.answer), parserVersion: SITES_PARSER_VERSION,
      };
      await writeFile(path.join(DIR, "clean", `${key}.json`), JSON.stringify(rec, null, 1), "utf8");
      ok++;
    } else parseFail++;
    await appendFile(path.join(DIR, "manifest.jsonl"), JSON.stringify({ id: u.id, key, url: u.url, status: 200, ok: good, fetchedAt }) + "\n");
    if ((i + 1) % 100 === 0) log(`${i + 1}/${todo.length} fetched (${ok} parsed, ${parseFail} unparsed)`);
  }
  log(`finished run: ${ok} parsed, ${parseFail} unparsed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
