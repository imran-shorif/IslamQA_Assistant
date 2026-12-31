/**
 * Dense retrieval (thesis Ch. 3.3, Eq. 2.1): queries and passages are encoded into one shared vector
 * space and ranked by cosine similarity.
 *
 * Encoder choice (documented for the thesis): intfloat/multilingual-e5-small (ONNX export
 * Xenova/multilingual-e5-small, 8-bit quantized), run locally with transformers.js.
 *  - multilingual: a Bengali / Banglish question and an English fatwa land in the same space;
 *  - local and deterministic: no API quota, and experiment runs are reproducible;
 *  - E5 convention: "query: " / "passage: " prefixes, mean pooling, L2-normalized vectors
 *    (so cosine similarity = dot product). Inputs are truncated at 512 tokens.
 */
import path from "node:path";
import { readFile } from "node:fs/promises";
import type { ChunkRecord } from "./chunker";

export const DENSE_MODEL = "Xenova/multilingual-e5-small";
export const DENSE_DTYPE = "q8";
export const DENSE_VERSION = "dense-e5small-q8/1";
export const MODEL_CACHE_DIR = path.join(process.cwd(), "pipeline", "data", "models");

type Extractor = (texts: string[], opts: { pooling: "mean"; normalize: boolean }) => Promise<{ dims: number[]; data: Float32Array }>;
let extractorPromise: Promise<Extractor> | undefined;

export function getEmbedder(): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline, env } = await import("@huggingface/transformers");
      env.cacheDir = MODEL_CACHE_DIR;
      if (process.env.VERCEL) env.allowRemoteModels = false; // models ship with the function
      return (await pipeline("feature-extraction", DENSE_MODEL, { dtype: DENSE_DTYPE })) as unknown as Extractor;
    })();
    extractorPromise.catch(() => (extractorPromise = undefined));
  }
  return extractorPromise;
}

/** Text the encoder sees for a passage: title + (short) question give the passage its topic. */
export function densePassageText(c: ChunkRecord): string {
  const q = c.question.length > 400 ? c.question.slice(0, 400) + "…" : c.question;
  return `passage: ${c.title}\n${q}\n${c.text}`;
}

/** Embeds texts in batches; returns one Float32Array of n × dim (row-major). */
export async function embedTexts(texts: string[], batchSize = 16, onProgress?: (done: number) => void): Promise<{ dim: number; vectors: Float32Array }> {
  const fe = await getEmbedder();
  let dim = 0;
  let vectors = new Float32Array(0);
  for (let i = 0; i < texts.length; i += batchSize) {
    const out = await fe(texts.slice(i, i + batchSize), { pooling: "mean", normalize: true });
    if (!dim) {
      dim = out.dims[1];
      vectors = new Float32Array(texts.length * dim);
    }
    vectors.set(out.data, i * dim);
    onProgress?.(Math.min(i + batchSize, texts.length));
  }
  return { dim, vectors };
}

export async function embedQuery(query: string): Promise<Float32Array> {
  const { vectors } = await embedTexts([`query: ${query}`]);
  return vectors;
}

export interface DenseIndex {
  model: string;
  version: string;
  dim: number;
  count: number;
  /** Float32 vectors, or 8-bit codes (value = code * scale) in the hosted copy */
  vectors: Float32Array | Int8Array;
  scale?: number;
}

export async function loadDenseIndex(indexDir: string): Promise<DenseIndex | null> {
  try {
    const meta = JSON.parse(await readFile(path.join(indexDir, "dense.json"), "utf8"));
    const int8 = meta.vectorType === "int8";
    const buf = await readFile(path.join(indexDir, int8 ? "dense.i8" : "dense.f32"));
    const vectors = int8 ? new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength) : new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
    if (vectors.length !== meta.count * meta.dim) return null;
    return { ...meta, vectors };
  } catch {
    return null;
  }
}

/** Top-k passages by cosine similarity (vectors are normalized, so a dot product suffices). */
export function searchDense(
  index: DenseIndex,
  queryVector: Float32Array,
  topK = 30,
  allow?: (docIndex: number) => boolean
): { docIndex: number; score: number }[] {
  const { dim, count, vectors, scale = 1 } = index;
  const hits: { docIndex: number; score: number }[] = [];
  for (let d = 0; d < count; d++) {
    if (allow && !allow(d)) continue;
    let s = 0;
    const off = d * dim;
    for (let j = 0; j < dim; j++) s += vectors[off + j] * queryVector[j];
    hits.push({ docIndex: d, score: s * scale });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, topK);
}

/**
 * Reciprocal Rank Fusion (thesis Eq. 3.2): S(c) = Σ_j 1 / (ρ + r_j(c)), r_j starting at 1;
 * a passage missing from a list adds nothing for that list.
 */
export const RRF_RHO = 60;
export function rrfFuse(lists: { docIndex: number }[][], rho = RRF_RHO): { docIndex: number; score: number; ranks: (number | null)[] }[] {
  const fused = new Map<number, { score: number; ranks: (number | null)[] }>();
  lists.forEach((list, j) => {
    list.forEach((h, r) => {
      const e = fused.get(h.docIndex) || { score: 0, ranks: lists.map(() => null) };
      e.score += 1 / (rho + r + 1);
      e.ranks[j] = r + 1;
      fused.set(h.docIndex, e);
    });
  });
  return [...fused.entries()].map(([docIndex, e]) => ({ docIndex, ...e })).sort((a, b) => b.score - a.score);
}
