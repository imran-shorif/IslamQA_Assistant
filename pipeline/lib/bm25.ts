/**
 * Okapi BM25 lexical index (Robertson & Zaragoza 2009) over passage chunks.
 * Text normalization (kept separate from the stored original text, thesis Ch. 3.2):
 *  - Unicode NFKC, lower-case
 *  - Arabic: drop tashkeel/tatweel, unify alef/yaa/taa-marbuta forms
 *  - Bengali: drop zero-width joiners; nukta forms folded by NFKC
 *  - English: stop-word removal + a light suffix stemmer
 */
export const BM25_VERSION = "bm25/1";

const EN_STOP = new Set(
  "a an the and or but if then than so of to in on at by for with from as is are was were be been being it its this that these those there here which who whom whose what when where why how i you he she we they me him her us them my your his our their not no do does did done can could should would may might must shall will also such any all some more most other into about over after before up down out only very just".split(
    " "
  )
);

function stemEn(t: string): string {
  if (t.length <= 4) return t;
  for (const suf of ["ingly", "edly", "ing", "ies", "ied", "ness", "ment", "ed", "es", "ly", "s"]) {
    if (t.endsWith(suf) && t.length - suf.length >= 3) {
      if (suf === "ies" || suf === "ied") return t.slice(0, -3) + "y";
      return t.slice(0, -suf.length);
    }
  }
  return t;
}

export function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "") // Arabic diacritics + tatweel
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[‌‍]/g, "");
}

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const raw of normalize(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []) {
    if (/^[a-z]+$/.test(raw)) {
      if (EN_STOP.has(raw) || raw.length < 2) continue;
      out.push(stemEn(raw));
    } else if (raw.length > 1) {
      out.push(raw);
    }
  }
  return out;
}

export interface Bm25Index {
  version: string;
  k1: number;
  b: number;
  docCount: number;
  avgDocLen: number;
  docIds: string[];
  docLens: number[];
  /** term -> [docIndex, termFreq][] */
  postings: Record<string, [number, number][]>;
}

export function buildBm25(docs: { id: string; text: string }[], k1 = 1.2, b = 0.75): Bm25Index {
  const postings: Record<string, [number, number][]> = {};
  const docLens: number[] = [];
  docs.forEach((d, i) => {
    const toks = tokenize(d.text);
    docLens.push(toks.length);
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const [t, f] of tf) (postings[t] ||= []).push([i, f]);
  });
  const avgDocLen = docLens.reduce((a, b2) => a + b2, 0) / Math.max(1, docLens.length);
  return { version: BM25_VERSION, k1, b, docCount: docs.length, avgDocLen, docIds: docs.map((d) => d.id), docLens, postings };
}

export function searchBm25(index: Bm25Index, query: string, topK = 10, allow?: (docIndex: number) => boolean): { docIndex: number; id: string; score: number }[] {
  const scores = new Map<number, number>();
  const terms = [...new Set(tokenize(query))];
  for (const t of terms) {
    const plist = index.postings[t];
    if (!plist) continue;
    const df = plist.length;
    const idf = Math.log(1 + (index.docCount - df + 0.5) / (df + 0.5));
    for (const [di, f] of plist) {
      if (allow && !allow(di)) continue;
      const norm = f + index.k1 * (1 - index.b + (index.b * index.docLens[di]) / index.avgDocLen);
      scores.set(di, (scores.get(di) || 0) + (idf * f * (index.k1 + 1)) / norm);
    }
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topK)
    .map(([docIndex, score]) => ({ docIndex, id: index.docIds[docIndex], score }));
}
