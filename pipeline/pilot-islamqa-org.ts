/**
 * Pilot collection run for IslamQA.org (thesis Ch. 5.2.1: small pilot before wider collection).
 *
 *   npx tsx pipeline/pilot-islamqa-org.ts
 *
 * - Reads the public sitemap once and caches the URL index locally.
 * - Picks a small, topic-balanced sample per madhhab (see PILOT_CONFIG).
 * - Fetches each page politely (fixed delay, identifying User-Agent, no retries around blocks).
 * - Keeps the raw HTML and the cleaned record separately, with SHA-256 checksums.
 * - Logs every failure instead of working around it.
 */
import { mkdir, readFile, writeFile, appendFile, access } from "node:fs/promises";
import path from "node:path";
import {
  buildUrlIndex,
  parseFatwaPage,
  politeFetch,
  sha256,
  sleep,
  USER_AGENT,
  PARSER_VERSION,
  type UrlIndexEntry,
  type FatwaRecord,
} from "./lib/islamqaOrg";

const PILOT_CONFIG = {
  madhhabs: ["hanafi", "shafii"],
  // Slug keywords per topic (English slugs on islamqa.org). Topics mirror the app's sample questions.
  topics: {
    chess: ["chess"],
    music: ["music", "musical-instrument"],
    fasting: ["fasting", "while-fasting", "break-the-fast"],
    prayer: ["missed-prayer", "qada-prayer", "praying-on-a-plane"],
    zakat: ["zakat"],
    interest: ["riba", "bank-interest", "mortgage"],
    tattoo: ["tattoo"],
    marriage: ["nikah", "mahr"],
    hijab: ["hijab", "niqab"],
    pictures: ["photography", "pictures-of-animate", "drawing-animate"],
  } as Record<string, string[]>,
  perTopicPerMadhhab: 2,
  maxPages: 40,
  delayMs: 3000,
};

const DATA_DIR = path.join(process.cwd(), "pipeline", "data", "islamqa.org");
const RAW_DIR = path.join(DATA_DIR, "raw");
const CLEAN_DIR = path.join(DATA_DIR, "clean");
const URL_INDEX_FILE = path.join(DATA_DIR, "url-index.jsonl");
const MANIFEST_FILE = path.join(DATA_DIR, "manifest.jsonl");
const FAILURES_FILE = path.join(DATA_DIR, "failures.jsonl");

const exists = (p: string) => access(p).then(() => true, () => false);
const log = (msg: string) => console.log(`[${new Date().toISOString()}] ${msg}`);

async function loadOrBuildUrlIndex(): Promise<UrlIndexEntry[]> {
  if (await exists(URL_INDEX_FILE)) {
    const lines = (await readFile(URL_INDEX_FILE, "utf8")).split("\n").filter(Boolean);
    log(`URL index loaded from cache: ${lines.length} entries`);
    return lines.map((l) => JSON.parse(l));
  }
  log("Building URL index from islamqa.org sitemaps (one-time)...");
  const entries = await buildUrlIndex(PILOT_CONFIG.delayMs, log);
  await writeFile(URL_INDEX_FILE, entries.map((e) => JSON.stringify(e)).join("\n") + "\n", "utf8");
  return entries;
}

function selectSample(index: UrlIndexEntry[], alreadyDone: Set<string>): { entry: UrlIndexEntry; topic: string }[] {
  const picked: { entry: UrlIndexEntry; topic: string }[] = [];
  const used = new Set<string>();
  for (const madhhab of PILOT_CONFIG.madhhabs) {
    for (const [topic, keywords] of Object.entries(PILOT_CONFIG.topics)) {
      const matches = index
        .filter((e) => e.madhhab === madhhab && keywords.some((k) => e.slug.includes(k)))
        .sort((a, b) => Number(b.fatwaId) - Number(a.fatwaId));
      let n = 0;
      for (const e of matches) {
        if (n >= PILOT_CONFIG.perTopicPerMadhhab) break;
        if (used.has(e.url)) continue;
        used.add(e.url);
        n++;
        if (!alreadyDone.has(e.url)) picked.push({ entry: e, topic });
      }
    }
  }
  return picked.slice(0, PILOT_CONFIG.maxPages);
}

async function main() {
  for (const d of [DATA_DIR, RAW_DIR, CLEAN_DIR]) await mkdir(d, { recursive: true });
  const startedAt = new Date().toISOString();

  const index = await loadOrBuildUrlIndex();
  const byMadhhab: Record<string, number> = {};
  for (const e of index) byMadhhab[e.madhhab] = (byMadhhab[e.madhhab] || 0) + 1;
  log(`Index by madhhab: ${JSON.stringify(byMadhhab)}`);

  const done = new Set<string>();
  if (await exists(MANIFEST_FILE)) {
    for (const l of (await readFile(MANIFEST_FILE, "utf8")).split("\n").filter(Boolean)) done.add(JSON.parse(l).url);
  }
  const sample = selectSample(index, done);
  log(`Pilot sample: ${sample.length} new pages (already collected: ${done.size})`);

  let ok = 0;
  let failed = 0;
  for (const [i, { entry, topic }] of sample.entries()) {
    if (i > 0) await sleep(PILOT_CONFIG.delayMs);
    const fetchedAt = new Date().toISOString();
    const fail = async (reason: string, status?: number) => {
      failed++;
      log(`FAIL ${entry.url}: ${reason}`);
      await appendFile(FAILURES_FILE, JSON.stringify({ url: entry.url, topic, reason, status, at: fetchedAt }) + "\n");
    };
    try {
      const res = await politeFetch(entry.url);
      if (res.status !== 200) {
        await fail(`HTTP ${res.status}`, res.status);
        if (res.status === 403 || res.status === 429) {
          log("Access refused / rate limited: stopping the pilot instead of retrying.");
          break;
        }
        continue;
      }
      if (res.finalUrl.replace(/\/$/, "") !== entry.url.replace(/\/$/, "")) {
        await fail(`redirected to ${res.finalUrl}`, res.status);
        continue;
      }
      const rawSha256 = sha256(res.body);
      const rawFile = path.join(RAW_DIR, `${entry.fatwaId}.html`);
      await writeFile(rawFile, res.body, "utf8");

      const parsed = parseFatwaPage(res.body, entry);
      if ("reason" in parsed) {
        await fail(`parse: ${parsed.reason}`, res.status);
        continue;
      }
      const record: FatwaRecord = { url: entry.url, fetchedAt, rawSha256, ...parsed.data };
      await writeFile(path.join(CLEAN_DIR, `${entry.fatwaId}.json`), JSON.stringify(record, null, 2), "utf8");
      await appendFile(
        MANIFEST_FILE,
        JSON.stringify({
          url: entry.url,
          fatwaId: entry.fatwaId,
          madhhab: entry.madhhab,
          institution: entry.institution,
          topic,
          title: record.title,
          fetchedAt,
          rawSha256,
          cleanSha256: record.cleanSha256,
          questionChars: record.question.length,
          answerChars: record.answer.length,
        }) + "\n"
      );
      ok++;
      log(`OK ${entry.madhhab}/${topic} #${entry.fatwaId} "${record.title}" (${record.answer.length} chars)`);
    } catch (err: any) {
      await fail(`network: ${err?.name || err}`);
    }
  }

  const summary = {
    startedAt,
    finishedAt: new Date().toISOString(),
    userAgent: USER_AGENT,
    parserVersion: PARSER_VERSION,
    config: PILOT_CONFIG,
    indexSize: index.length,
    indexByMadhhab: byMadhhab,
    attempted: sample.length,
    collected: ok,
    failed,
  };
  await writeFile(path.join(DATA_DIR, `run-${startedAt.replace(/[:.]/g, "-")}.json`), JSON.stringify(summary, null, 2), "utf8");
  log(`Done: ${ok} collected, ${failed} failed (of ${sample.length}).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
