/**
 * Wider collection run for IslamQA.org (after the pilot, thesis Ch. 5.2.1).
 *
 *   npx tsx pipeline/collect-islamqa-org.ts [--max 1100] [--per-topic 8] [--delay 3000]
 *
 * Same polite rules as the pilot: identifying User-Agent, fixed delay between pages, no retries
 * around blocks (stops on 403/429), raw HTML + cleaned record kept separately with checksums,
 * every failure logged. Resumable: pages already in manifest.jsonl are skipped.
 *
 * Sample:
 *  - madhhabs with a small archive (maliki, hanbali) are collected in full;
 *  - large archives (hanafi, shafii) are sampled per topic, newest first.
 */
import { mkdir, readFile, writeFile, appendFile, access } from "node:fs/promises";
import path from "node:path";
import {
  parseFatwaPage,
  politeFetch,
  sha256,
  sleep,
  USER_AGENT,
  PARSER_VERSION,
  type UrlIndexEntry,
  type FatwaRecord,
} from "./lib/islamqaOrg";

const args = process.argv.slice(2);
const opt = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};

export const TOPICS: Record<string, string[]> = {
  chess: ["chess"],
  cards: ["playing-cards", "cards"],
  games: ["video-game", "games", "sports"],
  music: ["music", "musical-instrument", "nasheed"],
  fasting: ["fasting", "fast", "ramadan", "suhoor", "iftar"],
  prayer: ["prayer", "salah", "salat", "namaz"],
  qada: ["missed-prayer", "qada"],
  travel: ["traveller", "traveler", "qasr", "travel"],
  wudu: ["wudu", "ablution", "ghusl", "tayammum"],
  menstruation: ["menstruation", "menses", "haid", "period", "istihada"],
  zakat: ["zakat", "zakah", "sadaqa"],
  fitr: ["fitr", "fitrana"],
  interest: ["riba", "interest", "mortgage", "insurance"],
  trade: ["business", "trade", "stock", "shares", "crypto", "bitcoin", "loan"],
  tattoo: ["tattoo"],
  marriage: ["nikah", "marriage", "mahr", "wedding"],
  divorce: ["divorce", "talaq", "khula", "iddah"],
  hijab: ["hijab", "niqab", "awrah"],
  pictures: ["photography", "pictures", "images", "drawing", "photo"],
  food: ["halal-meat", "meat", "gelatin", "alcohol", "food", "slaughter"],
  smoking: ["smoking", "vape", "cigarette"],
  medicine: ["inhaler", "injection", "medicine", "vaccine", "surgery"],
  funeral: ["janazah", "funeral", "burial", "grave"],
  qurbani: ["qurbani", "udhiyah", "udhiya", "sacrifice"],
  hajj: ["hajj", "umrah", "ihram"],
  inheritance: ["inheritance", "will", "estate"],
  quran: ["quran", "recitation", "mushaf"],
  dua: ["dua", "istikhara", "dhikr"],
  tahajjud: ["tahajjud", "witr", "taraweeh", "nafl"],
  beard: ["beard", "hair", "shaving"],
  dress: ["gold", "silk", "clothing", "trousers"],
  animals: ["dog", "cat", "animal"],
  oaths: ["oath", "vow", "kaffarah", "kaffara"],
  mosque: ["masjid", "mosque", "jumuah", "jummah", "friday"],
  laylatulqadr: ["laylatul-qadr", "night-of-power", "qadr"],
};

const CONFIG = {
  // --full shafii,maliki collects those madhhabs in full (no topic sampling)
  fullMadhhabs: args.includes("--full") ? args[args.indexOf("--full") + 1].split(",") : ["maliki", "hanbali"],
  sampledMadhhabs: args.includes("--full") ? [] : ["hanafi", "shafii"],
  perTopicPerMadhhab: opt("per-topic", 8),
  maxPages: opt("max", 1100),
  delayMs: opt("delay", 3000),
};

const DATA_DIR = path.join(process.cwd(), "pipeline", "data", "islamqa.org");
const RAW_DIR = path.join(DATA_DIR, "raw");
const CLEAN_DIR = path.join(DATA_DIR, "clean");
const URL_INDEX_FILE = path.join(DATA_DIR, "url-index.jsonl");
const MANIFEST_FILE = path.join(DATA_DIR, "manifest.jsonl");
const FAILURES_FILE = path.join(DATA_DIR, "failures.jsonl");

const exists = (p: string) => access(p).then(() => true, () => false);
const log = (msg: string) => console.log(`[${new Date().toISOString()}] ${msg}`);

const slugHas = (slug: string, k: string) => new RegExp(`(^|-)${k}(-|$)`).test(slug) || (k.includes("-") && slug.includes(k));
const topicOf = (slug: string) => Object.entries(TOPICS).find(([, ks]) => ks.some((k) => slugHas(slug, k)))?.[0] || "other";

function selectSample(index: UrlIndexEntry[], done: Set<string>) {
  const picked: { entry: UrlIndexEntry; topic: string }[] = [];
  const used = new Set<string>(done);
  // 1. topic-sampled large archives (round-robin over topics so a cap keeps the balance)
  const perTopic: { entry: UrlIndexEntry; topic: string }[][] = [];
  for (const madhhab of CONFIG.sampledMadhhabs) {
    const pool = index.filter((e) => e.madhhab === madhhab).sort((a, b) => Number(b.fatwaId) - Number(a.fatwaId));
    for (const [topic, keywords] of Object.entries(TOPICS)) {
      const list: { entry: UrlIndexEntry; topic: string }[] = [];
      // count what is already collected for this topic/madhhab toward the quota
      let have = 0;
      for (const e of pool) {
        if (!keywords.some((k) => slugHas(e.slug, k))) continue;
        if (done.has(e.url)) { have++; continue; }
        if (used.has(e.url)) continue;
        if (have + list.length >= CONFIG.perTopicPerMadhhab) break;
        used.add(e.url);
        list.push({ entry: e, topic });
      }
      perTopic.push(list);
    }
  }
  // 2. small archives in full
  const full = index
    .filter((e) => CONFIG.fullMadhhabs.includes(e.madhhab) && !used.has(e.url))
    .map((e) => ({ entry: e, topic: topicOf(e.slug) }));

  for (let round = 0; perTopic.some((l) => l.length > round); round++) {
    for (const l of perTopic) if (l[round]) picked.push(l[round]);
  }
  picked.push(...full);
  return picked.slice(0, CONFIG.maxPages);
}

async function main() {
  for (const d of [DATA_DIR, RAW_DIR, CLEAN_DIR]) await mkdir(d, { recursive: true });
  if (!(await exists(URL_INDEX_FILE))) throw new Error("URL index missing: run pipeline/pilot-islamqa-org.ts first.");
  const startedAt = new Date().toISOString();
  const index: UrlIndexEntry[] = (await readFile(URL_INDEX_FILE, "utf8")).split("\n").filter(Boolean).map((l) => JSON.parse(l));

  const done = new Set<string>();
  if (await exists(MANIFEST_FILE)) {
    for (const l of (await readFile(MANIFEST_FILE, "utf8")).split("\n").filter(Boolean)) done.add(JSON.parse(l).url);
  }
  const sample = selectSample(index, done);
  const plan: Record<string, number> = {};
  for (const s of sample) plan[s.entry.madhhab] = (plan[s.entry.madhhab] || 0) + 1;
  log(`Collection plan: ${sample.length} new pages ${JSON.stringify(plan)} (already collected: ${done.size}); delay ${CONFIG.delayMs} ms`);
  if (args.includes("--dry")) {
    const byTopic: Record<string, number> = {};
    for (const s of sample) byTopic[s.topic] = (byTopic[s.topic] || 0) + 1;
    log(`By topic: ${JSON.stringify(byTopic)}`);
    return;
  }

  let ok = 0;
  let failed = 0;
  let stoppedReason: string | undefined;
  let netErrors = 0;
  for (const [i, { entry, topic }] of sample.entries()) {
    if (i > 0) await sleep(CONFIG.delayMs);
    const fetchedAt = new Date().toISOString();
    const fail = async (reason: string, status?: number) => {
      failed++;
      log(`FAIL ${entry.url}: ${reason}`);
      await appendFile(FAILURES_FILE, JSON.stringify({ url: entry.url, topic, reason, status, at: fetchedAt }) + "\n");
    };
    try {
      const res = await politeFetch(entry.url);
      netErrors = 0;
      if (res.status !== 200) {
        await fail(`HTTP ${res.status}`, res.status);
        if (res.status === 403 || res.status === 429) {
          stoppedReason = `HTTP ${res.status}`;
          log("Access refused / rate limited: stopping instead of retrying.");
          break;
        }
        continue;
      }
      if (res.finalUrl.replace(/\/$/, "") !== entry.url.replace(/\/$/, "")) {
        await fail(`redirected to ${res.finalUrl}`, res.status);
        continue;
      }
      const rawSha256 = sha256(res.body);
      await writeFile(path.join(RAW_DIR, `${entry.fatwaId}.html`), res.body, "utf8");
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
      if (ok % 25 === 0 || i === sample.length - 1) log(`progress: ${i + 1}/${sample.length} (ok ${ok}, failed ${failed})`);
    } catch (err: any) {
      await fail(`network: ${err?.name || err}`);
      // connection lost: back off 1..10 min instead of racing through the list; give up after 60 in a row
      if (++netErrors >= 60) { stoppedReason = "60 network errors in a row"; break; }
      if (netErrors >= 3) await sleep(Math.min(60000 * (netErrors - 2), 600000));
    }
  }

  const summary = {
    kind: "collection",
    startedAt,
    finishedAt: new Date().toISOString(),
    userAgent: USER_AGENT,
    parserVersion: PARSER_VERSION,
    config: { ...CONFIG, topics: Object.keys(TOPICS) },
    plan,
    attempted: sample.length,
    collected: ok,
    failed,
    stoppedReason,
  };
  await writeFile(path.join(DATA_DIR, `run-${startedAt.replace(/[:.]/g, "-")}.json`), JSON.stringify(summary, null, 2), "utf8");
  log(`Done: ${ok} collected, ${failed} failed (of ${sample.length})${stoppedReason ? `, stopped: ${stoppedReason}` : ""}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
