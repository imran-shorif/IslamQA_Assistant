/**
 * Section/paragraph-based chunking (thesis Ch. 3.2): a chunk keeps a statement together with its
 * explanation, never splits inside a paragraph unless the paragraph alone is too long, and records
 * exact character offsets into the original answer text so citations can be traced back.
 */
export interface ChunkRecord {
  chunkId: string; // "<source>:<fatwaId>#<n>"
  source: string;
  fatwaId: string;
  url: string;
  originalSourceUrl?: string;
  madhhab: string;
  institution: string;
  title: string;
  question: string;
  /** Passage text exactly as it appears in the cleaned answer (answer.slice(start, end)) */
  text: string;
  start: number;
  end: number;
  chunkIndex: number;
  chunkCount: number;
}

export const CHUNK_TARGET_CHARS = 1200;
export const CHUNK_MAX_CHARS = 1800;
export const CHUNKER_VERSION = "para-chunker/1";

/** Paragraph spans [start, end) in `text`, split on blank lines. */
function paragraphSpans(text: string): [number, number][] {
  const spans: [number, number][] = [];
  const re = /\n\s*\n/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) spans.push([last, m.index]);
    last = m.index + m[0].length;
  }
  if (last < text.length) spans.push([last, text.length]);
  return spans.filter(([s, e]) => text.slice(s, e).trim().length > 0);
}

/** Splits an over-long paragraph at sentence ends (., ?, !, ۔, ؟) near the target size. */
function splitLong(text: string, [s, e]: [number, number]): [number, number][] {
  const out: [number, number][] = [];
  let start = s;
  while (e - start > CHUNK_MAX_CHARS) {
    const window = text.slice(start, start + CHUNK_MAX_CHARS);
    let cut = -1;
    const re = /[.?!؟۔](\s|$)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(window)) !== null) {
      if (m.index + 1 >= CHUNK_TARGET_CHARS * 0.6) {
        cut = m.index + 1;
        if (m.index + 1 >= CHUNK_TARGET_CHARS) break;
      }
    }
    if (cut < 0) cut = window.lastIndexOf(" ") > 0 ? window.lastIndexOf(" ") : CHUNK_MAX_CHARS;
    out.push([start, start + cut]);
    start += cut;
    while (start < e && /\s/.test(text[start])) start++;
  }
  if (start < e) out.push([start, e]);
  return out;
}

export function chunkAnswer(answer: string): [number, number][] {
  const pieces = paragraphSpans(answer).flatMap((span) => (span[1] - span[0] > CHUNK_MAX_CHARS ? splitLong(answer, span) : [span]));
  // Greedily merge consecutive paragraphs up to the target size
  const chunks: [number, number][] = [];
  for (const [s, e] of pieces) {
    const cur = chunks[chunks.length - 1];
    if (cur && e - cur[0] <= CHUNK_TARGET_CHARS) cur[1] = e;
    else chunks.push([s, e]);
  }
  // Fold a tiny trailing chunk (e.g. "Allah knows best" / signature) into the previous one
  if (chunks.length > 1 && chunks[chunks.length - 1][1] - chunks[chunks.length - 1][0] < 200) {
    const tail = chunks.pop()!;
    chunks[chunks.length - 1][1] = tail[1];
  }
  return chunks;
}

export function chunkRecord(rec: {
  source: string;
  fatwaId: string;
  url: string;
  originalSourceUrl?: string;
  madhhab: string;
  institution: string;
  title: string;
  question: string;
  answer: string;
}): ChunkRecord[] {
  const spans = chunkAnswer(rec.answer);
  return spans.map(([start, end], i) => ({
    chunkId: `${rec.source}:${rec.fatwaId}#${i}`,
    source: rec.source,
    fatwaId: rec.fatwaId,
    url: rec.url,
    originalSourceUrl: rec.originalSourceUrl,
    madhhab: rec.madhhab,
    institution: rec.institution,
    title: rec.title,
    question: rec.question,
    text: rec.answer.slice(start, end),
    start,
    end,
    chunkIndex: i,
    chunkCount: spans.length,
  }));
}
