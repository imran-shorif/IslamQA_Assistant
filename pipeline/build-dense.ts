/**
 * Builds the dense (embedding) index for the passages in pipeline/data/index/chunks.jsonl.
 * Run after pipeline/build-index.ts.
 *
 *   npx tsx pipeline/build-dense.ts
 *
 * Output (pipeline/data/index/):
 *   dense.f32    float32 vectors, row i = chunks.jsonl line i (L2-normalized)
 *   dense.json   model, version, dim, count and a checksum of the chunk ids (to detect a stale index)
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ChunkRecord } from "./lib/chunker";
import { densePassageText, embedTexts, DENSE_MODEL, DENSE_DTYPE, DENSE_VERSION } from "./lib/dense";

const INDEX_DIR = path.join(process.cwd(), "pipeline", "data", "index");

async function main() {
  const chunks: ChunkRecord[] = (await readFile(path.join(INDEX_DIR, "chunks.jsonl"), "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const t0 = Date.now();
  console.log(`Embedding ${chunks.length} passages with ${DENSE_MODEL} (${DENSE_DTYPE})...`);
  let last = 0;
  const { dim, vectors } = await embedTexts(chunks.map(densePassageText), 16, (done) => {
    if (done - last >= 200 || done === chunks.length) {
      last = done;
      console.log(`  ${done}/${chunks.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  });
  await writeFile(path.join(INDEX_DIR, "dense.f32"), Buffer.from(vectors.buffer, vectors.byteOffset, vectors.byteLength));
  const meta = {
    builtAt: new Date().toISOString(),
    model: DENSE_MODEL,
    dtype: DENSE_DTYPE,
    version: DENSE_VERSION,
    pooling: "mean",
    normalized: true,
    prefixes: { query: "query: ", passage: "passage: " },
    passageText: "title + question (first 400 chars) + passage",
    dim,
    count: chunks.length,
    chunkIdsSha256: createHash("sha256").update(chunks.map((c) => c.chunkId).join("\n")).digest("hex"),
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  await writeFile(path.join(INDEX_DIR, "dense.json"), JSON.stringify(meta, null, 2), "utf8");
  console.log(JSON.stringify(meta, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
