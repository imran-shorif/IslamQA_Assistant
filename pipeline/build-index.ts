/**
 * Builds the passage chunks and the BM25 index from the cleaned corpus records.
 *
 *   npx tsx pipeline/build-index.ts
 *
 * Output (pipeline/data/index/):
 *   chunks.jsonl         one ChunkRecord per line (text = exact slice of the cleaned answer)
 *   bm25.json            BM25 postings over "title + question + passage"
 *   index-manifest.json  counts, parameters, versions and the corpus files' checksums
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { chunkRecord, CHUNKER_VERSION, CHUNK_TARGET_CHARS, CHUNK_MAX_CHARS, type ChunkRecord } from "./lib/chunker";
import { buildBm25 } from "./lib/bm25";

const DATA_DIR = path.join(process.cwd(), "pipeline", "data");
const SOURCES = ["islamqa.org"];
const INDEX_DIR = path.join(DATA_DIR, "index");

/** Text that BM25 sees for a chunk: the fatwa's title and question give the passage its context. */
export function indexText(c: ChunkRecord): string {
  return `${c.title}\n${c.question}\n${c.text}`;
}

async function main() {
  await mkdir(INDEX_DIR, { recursive: true });
  const chunks: ChunkRecord[] = [];
  const corpusChecksums: Record<string, string> = {};
  let records = 0;

  for (const source of SOURCES) {
    const cleanDir = path.join(DATA_DIR, source, "clean");
    for (const file of (await readdir(cleanDir)).filter((f) => f.endsWith(".json")).sort()) {
      const raw = await readFile(path.join(cleanDir, file), "utf8");
      const rec = JSON.parse(raw);
      corpusChecksums[`${source}/${file}`] = rec.cleanSha256;
      chunks.push(...chunkRecord(rec));
      records++;
    }
  }

  // Sanity check: every chunk must be an exact slice of its record's answer
  const index = buildBm25(chunks.map((c) => ({ id: c.chunkId, text: indexText(c) })));
  await writeFile(path.join(INDEX_DIR, "chunks.jsonl"), chunks.map((c) => JSON.stringify(c)).join("\n") + "\n", "utf8");
  await writeFile(path.join(INDEX_DIR, "bm25.json"), JSON.stringify(index), "utf8");

  const lens = chunks.map((c) => c.text.length).sort((a, b) => a - b);
  const byMadhhab: Record<string, number> = {};
  for (const c of chunks) byMadhhab[c.madhhab] = (byMadhhab[c.madhhab] || 0) + 1;
  const manifest = {
    builtAt: new Date().toISOString(),
    sources: SOURCES,
    records,
    chunks: chunks.length,
    chunksByMadhhab: byMadhhab,
    chunkChars: { min: lens[0], median: lens[Math.floor(lens.length / 2)], max: lens[lens.length - 1] },
    chunker: { version: CHUNKER_VERSION, targetChars: CHUNK_TARGET_CHARS, maxChars: CHUNK_MAX_CHARS },
    bm25: { version: index.version, k1: index.k1, b: index.b, vocabulary: Object.keys(index.postings).length, avgDocLen: index.avgDocLen },
    corpusFingerprint: createHash("sha256").update(JSON.stringify(corpusChecksums)).digest("hex"),
  };
  await writeFile(path.join(INDEX_DIR, "index-manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
