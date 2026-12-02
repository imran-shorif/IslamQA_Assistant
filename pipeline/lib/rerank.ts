/**
 * Cross-encoder reranking (thesis Ch. 3.3, Fig. 3.1 stage 3): the query and each candidate passage
 * are read together by one transformer, which outputs a relevance score. Slower than BM25 / dense
 * (one forward pass per pair), so it only reorders the few candidates that retrieval already found.
 *
 * Models (local, transformers.js, 8-bit quantized ONNX):
 *  - "minilm": Xenova/ms-marco-MiniLM-L-6-v2 (22 MB, English; MS MARCO passage ranking). The query
 *    given to it is the English rewrite q' (glossary terms + LLM keywords), never the Bengali text.
 *  - "bge-m3": onnx-community/bge-reranker-v2-m3-ONNX (544 MB, multilingual incl. Bengali; slower).
 * Choose with RERANK_MODEL=minilm|bge-m3|off (default minilm).
 */
import { MODEL_CACHE_DIR } from "./dense";

export type RerankModelKey = "minilm" | "bge-m3";
export const RERANK_MODELS: Record<RerankModelKey, { id: string; dtype: string; multilingual: boolean; maxLength: number }> = {
  minilm: { id: "Xenova/ms-marco-MiniLM-L-6-v2", dtype: "q8", multilingual: false, maxLength: 512 },
  "bge-m3": { id: "onnx-community/bge-reranker-v2-m3-ONNX", dtype: "q8", multilingual: true, maxLength: 512 },
};

interface Loaded {
  tokenizer: any;
  model: any;
}
const cache = new Map<RerankModelKey, Promise<Loaded>>();

export function loadReranker(key: RerankModelKey): Promise<Loaded> {
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const { AutoTokenizer, AutoModelForSequenceClassification, env } = await import("@huggingface/transformers");
      env.cacheDir = MODEL_CACHE_DIR;
      const { id, dtype } = RERANK_MODELS[key];
      const [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(id),
        AutoModelForSequenceClassification.from_pretrained(id, { dtype: dtype as any }),
      ]);
      return { tokenizer, model };
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
}

/** Relevance scores (logits; higher = more relevant) for (query, passage) pairs, in input order. */
export async function rerankScores(key: RerankModelKey, query: string, passages: string[], batchSize = 8): Promise<number[]> {
  const { tokenizer, model } = await loadReranker(key);
  const scores: number[] = [];
  for (let i = 0; i < passages.length; i += batchSize) {
    const batch = passages.slice(i, i + batchSize);
    const inputs = tokenizer(new Array(batch.length).fill(query), {
      text_pair: batch,
      padding: true,
      truncation: true,
      max_length: RERANK_MODELS[key].maxLength,
    });
    const { logits } = await model(inputs);
    const data = logits.data as Float32Array;
    const perRow = data.length / batch.length;
    for (let r = 0; r < batch.length; r++) scores.push(data[r * perRow]);
  }
  return scores;
}

export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
