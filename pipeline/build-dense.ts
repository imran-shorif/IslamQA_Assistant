/**
 * Builds the dense (embedding) index for the passages in pipeline/data/index/corpus.db.
 * Run after pipeline/build-index.ts.
 *
 *   npx tsx pipeline/build-dense.ts
 *
 * Resumable: vectors are appended to dense.f32.partial in passage order, so a stopped run (sleep,
 * power cut) continues from the last finished batch. On completion the file becomes:
 *   dense.f32    float32 vectors, row i = passage i (chunk rowid) (L2-normalized)
 *   dense.json   model, version, dim, count and the chunk-id checksum from the index (to detect a stale index)
 */
import { appendFile, rename, stat, truncate, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { ChunkRecord } from "./lib/chunker";
import { CorpusDb } from "./lib/corpusDb";
import { densePassageText, embedTexts, DENSE_MODEL, DENSE_DTYPE, DENSE_VERSION } from "./lib/dense";

const INDEX_DIR = path.join(process.cwd(), "pipeline", "data", "index");
const DIM = 384; // multilingual-e5-small
const BATCH = 16;
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);

async function main() {
  const db = CorpusDb.open(INDEX_DIR);
  if (!db) throw new Error("corpus.db missing: run pipeline/build-index.ts first");
  const ids = db.meta("chunkIdsSha256")!;
  const partial = path.join(INDEX_DIR, "dense.f32.partial");
  const partialMeta = path.join(INDEX_DIR, "dense.partial.json");

  // Resume only if the partial file belongs to this exact index
  let start = 0;
  if (existsSync(partial) && existsSync(partialMeta)) {
    const pm = JSON.parse(await (await import("node:fs/promises")).readFile(partialMeta, "utf8"));
    if (pm.chunkIdsSha256 === ids) start = Math.floor((await stat(partial)).size / (DIM * 4));
    // drop a half-written row left by a hard stop, so later rows stay aligned
    if (start > 0) await truncate(partial, start * DIM * 4);
  }
  if (start === 0) {
    await writeFile(partial, Buffer.alloc(0));
    await writeFile(partialMeta, JSON.stringify({ chunkIdsSha256: ids, startedAt: new Date().toISOString() }), "utf8");
  }
  const total = db.count;
  log(`Embedding ${total} passages with ${DENSE_MODEL} (${DENSE_DTYPE}), starting at ${start}`);
  const stmt = db.db.prepare("SELECT json FROM chunk WHERE rowid >= ? AND rowid < ? ORDER BY rowid");
  const t0 = Date.now();
  const STEP = 512; // passages read and appended per step
  for (let i = start; i < total; i += STEP) {
    const rows = stmt.all(i, Math.min(i + STEP, total)) as any[];
    const texts = rows.map((r) => densePassageText(JSON.parse(r.json) as ChunkRecord));
    const { dim, vectors } = await embedTexts(texts, BATCH);
    if (dim !== DIM) throw new Error(`unexpected dim ${dim}`);
    await appendFile(partial, Buffer.from(vectors.buffer, vectors.byteOffset, vectors.byteLength));
    const done = i + rows.length;
    if (Math.floor(done / 5120) !== Math.floor(i / 5120) || done === total) {
      const rate = (done - start) / ((Date.now() - t0) / 1000);
      log(`${done}/${total} (${rate.toFixed(1)}/s, ~${((total - done) / rate / 3600).toFixed(1)} h left)`);
    }
  }

  await rename(partial, path.join(INDEX_DIR, "dense.f32"));
  const meta = {
    builtAt: new Date().toISOString(),
    model: DENSE_MODEL,
    dtype: DENSE_DTYPE,
    version: DENSE_VERSION,
    pooling: "mean",
    normalized: true,
    prefixes: { query: "query: ", passage: "passage: " },
    passageText: "title + question (first 400 chars) + passage",
    dim: DIM,
    count: total,
    chunkIdsSha256: ids,
  };
  await writeFile(path.join(INDEX_DIR, "dense.json"), JSON.stringify(meta, null, 2), "utf8");
  console.log(JSON.stringify(meta, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
