/**
 * Disk-based corpus index (SQLite, Node's built-in node:sqlite) for the full multi-portal corpus,
 * which no longer fits in memory as JSON on an 8 GB machine.
 *
 *   chunk(rowid = docIndex, chunkId, source, madhhab, json)   one ChunkRecord per passage
 *         (the hosted copy from pipeline/build-deploy-data.ts stores json deflated, as a BLOB)
 *   fts   FTS5 table over the passage's BM25 tokens ("ascii" tokenizer: the text is already our own
 *         normalized tokens joined by spaces, so FTS5 only splits on the spaces)
 *   fts_v fts5vocab over fts: document frequency per term
 *   meta(key, value)                                          build manifest
 *
 * Ranking is FTS5's built-in bm25() (Okapi BM25, k1 = 1.2, b = 0.75, the same parameters as
 * lib/bm25.ts); normalization and tokenization are unchanged (lib/bm25.ts tokenize()).
 */
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tokenize } from "./bm25";
import type { ChunkRecord } from "./chunker";

export const CORPUS_DB_FILE = "corpus.db";
export const CORPUS_DB_VERSION = "sqlite-fts5-bm25/1";

export const SCHEMA = `
CREATE TABLE chunk (rowid INTEGER PRIMARY KEY, chunkId TEXT NOT NULL, source TEXT NOT NULL, madhhab TEXT NOT NULL, json TEXT NOT NULL);
CREATE VIRTUAL TABLE fts USING fts5(tokens, content='', tokenize='ascii');
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/** Query text → FTS5 MATCH expression (any term may match; bm25 ranks by how many and how rare). */
export function ftsQuery(text: string): string | null {
  const terms = [...new Set(tokenize(text))];
  return terms.length ? terms.map((t) => `"${t}"`).join(" OR ") : null;
}

export interface SearchFilter {
  sources?: string[];
  madhhabs?: string[] | null;
}

export class CorpusDb {
  readonly db: DatabaseSync;
  readonly count: number;
  readonly docCount: number;
  private cache = new Map<number, ChunkRecord>();
  private getStmt;
  private dfStmt;

  constructor(private dir: string) {
    this.db = new DatabaseSync(path.join(dir, CORPUS_DB_FILE), { readOnly: true });
    this.db.exec("PRAGMA temp_store = MEMORY");
    this.db.exec("CREATE VIRTUAL TABLE IF NOT EXISTS temp.fts_v USING fts5vocab(main, 'fts', 'row')");
    // count(*) would scan the whole 2 GB chunk table; the builder records the count in meta
    this.count = Number(this.meta("chunks")) || (this.db.prepare("SELECT max(rowid) + 1 n FROM chunk").get() as any).n;
    this.docCount = this.count;
    this.getStmt = this.db.prepare("SELECT json FROM chunk WHERE rowid = ?");
    this.dfStmt = this.db.prepare("SELECT doc FROM temp.fts_v WHERE term = ?");
  }

  static open(dir: string): CorpusDb | null {
    return existsSync(path.join(dir, CORPUS_DB_FILE)) ? new CorpusDb(dir) : null;
  }

  private labels?: { sources: string[]; madhhabs: string[]; source: Uint8Array; madhhab: Uint8Array };

  /**
   * Per-passage source and madhhab as small integer arrays, for filters that run over every passage
   * (dense search). Reading them from SQLite means one scan of the 2 GB chunk table, so the result is
   * cached next to the database in chunk-labels.json (rebuilt when the index changes).
   */
  passageLabels() {
    if (this.labels) return this.labels;
    const file = path.join(this.dir, "chunk-labels.json");
    const ids = this.meta("chunkIdsSha256");
    if (existsSync(file)) {
      const j = JSON.parse(readFileSync(file, "utf8"));
      if (j.chunkIdsSha256 === ids && j.count === this.count)
        return (this.labels = { sources: j.sources, madhhabs: j.madhhabs, source: Uint8Array.from(Buffer.from(j.source, "base64")), madhhab: Uint8Array.from(Buffer.from(j.madhhab, "base64")) });
    }
    const sources: string[] = [], madhhabs: string[] = [];
    const source = new Uint8Array(this.count), madhhab = new Uint8Array(this.count);
    const code = (list: string[], v: string) => (list.includes(v) ? list.indexOf(v) : list.push(v) - 1);
    for (const r of this.db.prepare("SELECT rowid AS i, source, madhhab FROM chunk").iterate() as Iterable<any>) {
      source[r.i] = code(sources, r.source);
      madhhab[r.i] = code(madhhabs, r.madhhab);
    }
    writeFileSync(file, JSON.stringify({ chunkIdsSha256: ids, count: this.count, sources, madhhabs, source: Buffer.from(source).toString("base64"), madhhab: Buffer.from(madhhab).toString("base64") }));
    return (this.labels = { sources, madhhabs, source, madhhab });
  }

  /** Fast per-passage predicate for the same restriction search() applies in SQL */
  allowFn(filter: SearchFilter): (i: number) => boolean {
    const L = this.passageLabels();
    const okS = new Uint8Array(L.sources.length).map((_, k) => (!filter.sources || filter.sources.includes(L.sources[k]) ? 1 : 0));
    const okM = new Uint8Array(L.madhhabs.length).map((_, k) => (!filter.madhhabs || filter.madhhabs.includes(L.madhhabs[k]) ? 1 : 0));
    return (i) => okS[L.source[i]] === 1 && okM[L.madhhab[i]] === 1;
  }

  meta(key: string): string | undefined {
    return (this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key) as any)?.value;
  }

  chunk(i: number): ChunkRecord {
    let c = this.cache.get(i);
    if (!c) {
      const row = this.getStmt.get(i) as any;
      if (!row) throw new Error(`no chunk ${i}`);
      c = JSON.parse(typeof row.json === "string" ? row.json : inflateRawSync(row.json).toString("utf8")) as ChunkRecord;
      if (this.cache.size > 5000) this.cache.clear();
      this.cache.set(i, c);
    }
    return c;
  }

  /** Array-like view so existing code can keep writing idx.chunks[i] */
  chunksView(): ChunkRecord[] {
    return new Proxy([] as ChunkRecord[], {
      get: (t, p) => (typeof p === "string" && /^\d+$/.test(p) ? this.chunk(Number(p)) : p === "length" ? this.count : (t as any)[p]),
    });
  }

  /** Document frequency of a normalized token */
  df(term: string): number {
    return ((this.dfStmt.get(term) as any)?.doc as number) || 0;
  }

  /** BM25 top-k (score: higher is better), restricted to the allowed sources / madhhabs */
  search(text: string, k: number, filter: SearchFilter = {}): { docIndex: number; id: string; score: number }[] {
    const q = ftsQuery(text);
    if (!q) return [];
    const where: string[] = ["fts MATCH ?"];
    const params: (string | number)[] = [q];
    if (filter.sources) {
      where.push(`c.source IN (${filter.sources.map(() => "?").join(",") || "NULL"})`);
      params.push(...filter.sources);
    }
    if (filter.madhhabs) {
      where.push(`c.madhhab IN (${filter.madhhabs.map(() => "?").join(",") || "NULL"})`);
      params.push(...filter.madhhabs);
    }
    params.push(k);
    const rows = this.db
      .prepare(`SELECT fts.rowid AS i, c.chunkId AS id, -bm25(fts) AS s FROM fts CROSS JOIN chunk c ON c.rowid = fts.rowid WHERE ${where.join(" AND ")} ORDER BY bm25(fts) LIMIT ?`)
      .all(...params) as any[];
    return rows.map((r) => ({ docIndex: r.i, id: r.id, score: r.s }));
  }
}
