/**
 * Compact copy of the index for hosting: pipeline/data/index → pipeline/data/deploy/index.
 *   corpus.db   same passages and the same FTS5 index; the passage JSON is deflated
 *   dense.i8    vectors rounded to 8 bits with one global scale
 * The original index is only read. Run: node node_modules/tsx/dist/cli.mjs pipeline/build-deploy-data.ts
 */
import { DatabaseSync } from "node:sqlite";
import { deflateRawSync } from "node:zlib";
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SCHEMA } from "./lib/corpusDb";

const SRC = path.join(process.cwd(), "pipeline", "data", "index");
const OUT = path.join(process.cwd(), "pipeline", "data", "deploy", "index");
mkdirSync(OUT, { recursive: true });

const meta = JSON.parse(readFileSync(path.join(SRC, "dense.json"), "utf8"));
{
  const buf = readFileSync(path.join(SRC, "dense.f32"));
  const v = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  let max = 0;
  for (let i = 0; i < v.length; i++) if (Math.abs(v[i]) > max) max = Math.abs(v[i]);
  const scale = max / 127;
  const q = new Int8Array(v.length);
  for (let i = 0; i < v.length; i++) q[i] = Math.round(v[i] / scale);
  writeFileSync(path.join(OUT, "dense.i8"), q);
  writeFileSync(path.join(OUT, "dense.json"), JSON.stringify({ ...meta, vectorType: "int8", scale }, null, 2));
  console.log(`dense.i8 ${(q.length / 1e6).toFixed(0)} MB, scale ${scale}`);
}
copyFileSync(path.join(SRC, "chunk-labels.json"), path.join(OUT, "chunk-labels.json"));

const file = path.join(OUT, "corpus.db");
rmSync(file, { force: true });
// defensive: false lets us copy the FTS5 shadow tables (the index has no stored text to rebuild it from)
const db = new DatabaseSync(file, { defensive: false } as any);
db.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA cache_size = -100000");
db.exec(SCHEMA);
db.prepare("ATTACH ? AS src").run(path.join(SRC, "corpus.db"));
db.function("deflate", { deterministic: true }, (s: any) => deflateRawSync(s, { level: 9 }));
db.exec("BEGIN");
db.exec("INSERT INTO meta SELECT * FROM src.meta");
db.exec("INSERT INTO chunk SELECT rowid, chunkId, source, madhhab, deflate(json) FROM src.chunk ORDER BY rowid");
for (const t of ["config", "data", "idx", "docsize"]) db.exec(`DELETE FROM fts_${t}; INSERT INTO fts_${t} SELECT * FROM src.fts_${t}`);
db.exec("COMMIT");
db.close();
console.log(`corpus.db ${(statSync(file).size / 1e6).toFixed(0)} MB`);
