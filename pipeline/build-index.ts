/**
 * Builds the passage chunks and the BM25 index from the cleaned corpus records.
 *
 *   npx tsx pipeline/build-index.ts
 *
 * Output (pipeline/data/index/):
 *   corpus.db            SQLite: chunks + FTS5 BM25 index (see lib/corpusDb.ts); records are
 *                        streamed in, so the full corpus never has to fit in memory
 *   index-manifest.json  counts, parameters, versions and the corpus files' checksums fingerprint
 */
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { chunkRecord, CHUNKER_VERSION, CHUNK_TARGET_CHARS, CHUNK_MAX_CHARS, type ChunkRecord } from "./lib/chunker";
import { BM25_VERSION, tokenize } from "./lib/bm25";
import { CORPUS_DB_FILE, CORPUS_DB_VERSION, SCHEMA } from "./lib/corpusDb";

const DATA_DIR = path.join(process.cwd(), "pipeline", "data");
const SOURCES = ["islamqa.org", "banuri.edu.pk", "shafifiqh.org", "malikimadhab.org", "islamqa.info", "dar-alifta.org", "alorwahalwuthqa.com"].filter((s) => existsSync(path.join(DATA_DIR, s, "clean")));
const INDEX_DIR = path.join(DATA_DIR, "index");

/** Text that BM25 sees for a chunk: the fatwa's title and question give the passage its context. */
export function indexText(c: ChunkRecord): string {
  return `${c.title}\n${c.question}\n${c.text}`;
}

const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

async function main() {
  await mkdir(INDEX_DIR, { recursive: true });
  const tmp = path.join(INDEX_DIR, `${CORPUS_DB_FILE}.building`);
  await rm(tmp, { force: true });
  const db = new DatabaseSync(tmp);
  db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA cache_size = -200000;");
  db.exec(SCHEMA);
  const insChunk = db.prepare("INSERT INTO chunk (rowid, chunkId, source, madhhab, json) VALUES (?, ?, ?, ?, ?)");
  const insFts = db.prepare("INSERT INTO fts (rowid, tokens) VALUES (?, ?)");

  const fingerprint = createHash("sha256");
  const idsHash = createHash("sha256");
  const byMadhhab: Record<string, number> = {};
  const recordsBySource: Record<string, number> = {};
  const lenHist = new Map<number, number>(); // chunk length (rounded to 10) -> count, for min/median/max
  let records = 0, chunks = 0, tokensTotal = 0, minLen = Infinity, maxLen = 0;

  for (const source of SOURCES) {
    const cleanDir = path.join(DATA_DIR, source, "clean");
    const files = (await readdir(cleanDir)).filter((f) => f.endsWith(".json")).sort();
    db.exec("BEGIN");
    for (const file of files) {
      const rec = JSON.parse(await readFile(path.join(cleanDir, file), "utf8"));
      if (!rec.source) rec.source = source;
      fingerprint.update(`${source}/${file}:${rec.cleanSha256}\n`);
      for (const c of chunkRecord(rec)) {
        const toks = tokenize(indexText(c));
        insChunk.run(chunks, c.chunkId, c.source, c.madhhab, JSON.stringify(c));
        insFts.run(chunks, toks.join(" "));
        idsHash.update(c.chunkId + "\n");
        byMadhhab[c.madhhab] = (byMadhhab[c.madhhab] || 0) + 1;
        const L = c.text.length;
        minLen = Math.min(minLen, L);
        maxLen = Math.max(maxLen, L);
        lenHist.set(Math.round(L / 10), (lenHist.get(Math.round(L / 10)) || 0) + 1);
        tokensTotal += toks.length;
        chunks++;
      }
      records++;
      recordsBySource[source] = (recordsBySource[source] || 0) + 1;
      if (records % 5000 === 0) {
        db.exec("COMMIT; BEGIN");
        log(`${records} records, ${chunks} passages`);
      }
    }
    db.exec("COMMIT");
    log(`${source}: ${recordsBySource[source] || 0} records done`);
  }
  log("optimizing FTS index…");
  db.exec("INSERT INTO fts(fts) VALUES('optimize')");

  let acc = 0, median = 0;
  for (const [k, n] of [...lenHist.entries()].sort((a, b) => a[0] - b[0])) if ((acc += n) >= chunks / 2) { median = k * 10; break; }
  const manifest = {
    builtAt: new Date().toISOString(),
    sources: SOURCES,
    records,
    recordsBySource,
    chunks,
    chunksByMadhhab: byMadhhab,
    chunkChars: { min: minLen, median, max: maxLen },
    chunker: { version: CHUNKER_VERSION, targetChars: CHUNK_TARGET_CHARS, maxChars: CHUNK_MAX_CHARS },
    bm25: { version: BM25_VERSION, store: CORPUS_DB_VERSION, k1: 1.2, b: 0.75, avgDocLen: tokensTotal / Math.max(1, chunks) },
    chunkIdsSha256: idsHash.digest("hex"),
    corpusFingerprint: fingerprint.digest("hex"),
  };
  const setMeta = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(manifest)) setMeta.run(k, typeof v === "string" ? v : JSON.stringify(v));
  db.close();

  const final = path.join(INDEX_DIR, CORPUS_DB_FILE);
  await rm(final, { force: true });
  await rename(tmp, final);
  await writeFile(path.join(INDEX_DIR, "index-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
