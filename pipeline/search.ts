/**
 * Command-line search over the BM25 index (for checking retrieval quality).
 *
 *   npx tsx pipeline/search.ts "is playing chess halal" [--madhhab hanafi,shafii] [--k 5]
 */
import path from "node:path";
import { CorpusDb } from "./lib/corpusDb";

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

  const db = CorpusDb.open(INDEX_DIR);
  if (!db) throw new Error("No index: run pipeline/build-index.ts first");
  const t0 = Date.now();
  const hits = db.search(query, k, { madhhabs });
  console.log(`Query: "${query}"${madhhabs ? `  [madhhab: ${madhhabs.join(", ")}]` : ""}  (${Date.now() - t0} ms)\n`);
  if (!hits.length) console.log("No matching passages.");
  for (const [rank, h] of hits.entries()) {
    const c = db.chunk(h.docIndex);
    console.log(`${rank + 1}. [${h.score.toFixed(2)}] ${c.madhhab}/${c.institution} #${c.fatwaId} — ${c.title}`);
    console.log(`   ${c.url}  (passage ${c.chunkIndex + 1}/${c.chunkCount}, chars ${c.start}-${c.end})`);
    console.log(`   ${c.text.replace(/\s+/g, " ").slice(0, 200)}…\n`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
