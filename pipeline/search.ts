/**
 * Command-line search over the BM25 index (for checking retrieval quality).
 *
 *   npx tsx pipeline/search.ts "is playing chess halal" [--madhhab hanafi,shafii] [--k 5]
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { searchBm25, type Bm25Index } from "./lib/bm25";
import type { ChunkRecord } from "./lib/chunker";

const INDEX_DIR = path.join(process.cwd(), "pipeline", "data", "index");

async function main() {
  const args = process.argv.slice(2);
  const opt = (name: string) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const madhhabs = opt("madhhab")?.split(",");
  const k = Number(opt("k") || 5);
  const query = args.join(" ");
  if (!query) throw new Error('Usage: npx tsx pipeline/search.ts "query" [--madhhab hanafi] [--k 5]');

  const index: Bm25Index = JSON.parse(await readFile(path.join(INDEX_DIR, "bm25.json"), "utf8"));
  const chunks: ChunkRecord[] = (await readFile(path.join(INDEX_DIR, "chunks.jsonl"), "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

  const hits = searchBm25(index, query, k, madhhabs ? (i) => madhhabs.includes(chunks[i].madhhab) : undefined);
  console.log(`Query: "${query}"${madhhabs ? `  [madhhab: ${madhhabs.join(", ")}]` : ""}\n`);
  if (!hits.length) console.log("No matching passages.");
  for (const [rank, h] of hits.entries()) {
    const c = chunks[h.docIndex];
    console.log(`${rank + 1}. [${h.score.toFixed(2)}] ${c.madhhab}/${c.institution} #${c.fatwaId} — ${c.title}`);
    console.log(`   ${c.url}  (passage ${c.chunkIndex + 1}/${c.chunkCount}, chars ${c.start}-${c.end})`);
    console.log(`   ${c.text.replace(/\s+/g, " ").slice(0, 200)}…\n`);
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
