/**
 * IslamQA.org (multi-madhhab archive) — URL index + page extraction for the Search Fatwa corpus.
 *
 * URL shape: https://islamqa.org/{madhhab}/{institution}/{fatwaId}/{slug}/
 * Only the public sitemap and public fatwa pages are read; robots.txt allows these paths.
 */
import { createHash } from "node:crypto";

export const USER_AGENT = "SearchFatwaThesisBot/0.1 (University of Dhaka CSE undergraduate research pilot)";
export const PARSER_VERSION = "islamqa-org-parser/2";

export interface UrlIndexEntry {
  url: string;
  madhhab: string;
  institution: string;
  fatwaId: string;
  slug: string;
  lastmod?: string;
}

export interface FatwaRecord {
  source: "islamqa.org";
  url: string;
  canonicalUrl: string;
  madhhab: string;
  institution: string;
  fatwaId: string;
  title: string;
  question: string;
  answer: string;
  scholars: string[];
  publishedAt?: string;
  /** Link to the issuing institution's own page, when IslamQA.org provides one */
  originalSourceUrl?: string;
  /** How question and answer were separated: class | heading | none */
  splitMethod: string;
  fetchedAt: string;
  rawSha256: string;
  cleanSha256: string;
  parserVersion: string;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export async function politeFetch(url: string, timeoutMs = 15000): Promise<{ status: number; finalUrl: string; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml" },
      redirect: "follow",
      signal: controller.signal,
    });
    return { status: res.status, finalUrl: res.url || url, body: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export function parseIslamqaOrgUrl(url: string, lastmod?: string): UrlIndexEntry | null {
  const m = url.match(/^https:\/\/islamqa\.org\/([a-z]+)\/([a-z0-9-]+)\/(\d+)\/([^/]+)\/?$/i);
  if (!m) return null;
  return { url, madhhab: m[1].toLowerCase(), institution: m[2].toLowerCase(), fatwaId: m[3], slug: m[4], lastmod };
}

/** Lists every fatwa URL from the post sitemaps (sitemap index → sitemap-posts pages). */
export async function buildUrlIndex(delayMs: number, log: (msg: string) => void): Promise<UrlIndexEntry[]> {
  const index = await politeFetch("https://islamqa.org/sitemap.xml");
  if (index.status !== 200) throw new Error(`sitemap index returned HTTP ${index.status}`);
  const sitemapUrls = [...index.body.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => decodeEntities(m[1]))
    .filter((u) => u.includes("sitemap-posts"));

  const entries: UrlIndexEntry[] = [];
  for (const sm of sitemapUrls) {
    await sleep(delayMs);
    const page = await politeFetch(sm, 60000);
    if (page.status !== 200) {
      log(`sitemap ${sm} -> HTTP ${page.status} (skipped)`);
      continue;
    }
    for (const block of page.body.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = block[1].match(/<loc>([^<]+)<\/loc>/)?.[1];
      const lastmod = block[1].match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      const entry = loc ? parseIslamqaOrgUrl(decodeEntities(loc), lastmod) : null;
      if (entry) entries.push(entry);
    }
    log(`sitemap ${sm}: total ${entries.length} fatwa URLs so far`);
  }
  return entries;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
};

export function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED_ENTITIES[n.toLowerCase()] ?? m);
}

/** HTML fragment → readable plain text that keeps paragraph breaks and footnote markers. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, "\n\n")
      .replace(/<hr[^>]*>/gi, "\n---\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/[ \t ]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Returns the full outer HTML of the <div> that starts at `start`, matching nested divs. */
function balancedDiv(html: string, start: number): string | null {
  const tag = /<\/?div\b[^>]*>/gi;
  tag.lastIndex = start;
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(html)) !== null) {
    depth += m[0][1] === "/" ? -1 : 1;
    if (depth === 0) return html.slice(start, tag.lastIndex);
  }
  return null;
}

export type ParseResult = { ok: true; data: Omit<FatwaRecord, "fetchedAt" | "rawSha256" | "url"> } | { ok: false; reason: string };

/**
 * IslamQA.org re-publishes answers from many institutions, and each keeps its own markup:
 *  1. class markers with an institution prefix: dic-question/dic-answer, sb-question/sb-answer,
 *     fc-ques/fc-ans, coul-ques/coul-ans, ques-jbinoria/ans-jbinoria …
 *  2. no classes, just "Question:" / "Answer:" headings (Birmingham, SeekersGuidance …)
 *  3. only an answer container (<div id="answer">) or no markers at all.
 * Strategies are tried in that order; the one used is stored as `splitMethod`.
 */
function splitQuestionAnswer(qnaHtml: string): { question: string; answer: string; splitMethod: string } {
  // 1. Class markers
  const qClass = qnaHtml.match(/<div[^>]*class="[^"]*\b(?:[a-z]+-)?(?:question|ques)(?:-[a-z]+)?\b[^"]*"[^>]*>/i);
  const aClass = qnaHtml.match(/<div[^>]*class="[^"]*\b(?:[a-z]+-)?(?:answer|ans)(?:-[a-z]+)?\b(?!-footer)[^"]*"[^>]*>/i);
  if (aClass && aClass.index !== undefined) {
    const questionHtml = qClass && qClass.index !== undefined && qClass.index < aClass.index
      ? balancedDiv(qnaHtml, qClass.index) ?? qnaHtml.slice(qClass.index, aClass.index)
      : qnaHtml.slice(0, aClass.index);
    return {
      question: stripQuestionLabels(htmlToText(questionHtml)),
      answer: htmlToText(qnaHtml.slice(aClass.index)).replace(/^answer\s*:\s*/i, ""),
      splitMethod: "class",
    };
  }

  // 2/3. Text markers: the first line that is (or starts with) "Answer" / "الجواب"
  const text = htmlToText(qnaHtml);
  const marker = text.match(/^(?:#+\s*)?(?:answer|الجواب)\b[^\n]*$/im);
  if (marker && marker.index !== undefined) {
    const afterLabel = text.slice(marker.index).replace(/^(?:answer|الجواب)\s*:?\s*/i, "");
    return {
      question: stripQuestionLabels(text.slice(0, marker.index)),
      answer: afterLabel.trim(),
      splitMethod: "heading",
    };
  }
  return { question: "", answer: text, splitMethod: "none" };
}

/** Removes "Answered by …" lines and the "Question:" label from the question text. */
function stripQuestionLabels(text: string): string {
  return text
    .split("\n")
    .filter((l) => !/^answered by\b/i.test(l.trim()))
    .join("\n")
    .replace(/^\s*question\s*:?\s*/i, "")
    .replace(/(\n\s*---\s*)+$/, "")
    .trim();
}

export function parseFatwaPage(html: string, entry: UrlIndexEntry): ParseResult {
  const qnaStart = html.indexOf('<div id="qna_only"');
  if (qnaStart < 0) return { ok: false, reason: "qna_only block not found" };
  const qnaBlock = balancedDiv(html, qnaStart);
  if (!qnaBlock) return { ok: false, reason: "qna_only block not closed" };

  // The "Original Source Link" points to the issuing institution's own page — keep it as metadata
  const originalSourceDiv = qnaBlock.match(/<div class="original_source"[\s\S]*?<\/div>/i)?.[0] ?? "";
  const originalSourceUrl = originalSourceDiv.match(/href="([^"]+)"/i)?.[1];
  const qnaHtml = qnaBlock.replace(originalSourceDiv, "");

  const { question, answer, splitMethod } = splitQuestionAnswer(qnaHtml);
  if (answer.length < 40) return { ok: false, reason: `answer text too short (split: ${splitMethod})` };

  const answeredBy = [...htmlToText(qnaHtml).matchAll(/^answered by:?\s*(.+)$/gim)].map((m) => m[1].trim());

  const title = htmlToText(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "") || entry.slug.replace(/-/g, " ");
  const canonicalUrl = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1] ?? entry.url;
  const publishedAt = html.match(/<meta property="article:published_time" content="([^"]+)"/i)?.[1];

  // Scholar links appear in the post header, before the Q&A block
  const header = html.slice(Math.max(0, qnaStart - 6000), qnaStart);
  const scholars = Array.from(
    new Set([
      ...[...header.matchAll(/islamqa\.org\/scholar\/[^"]+"[^>]*>([^<]+)<\/a>/gi)].map((m) => decodeEntities(m[1]).trim()),
      ...answeredBy,
    ])
  );

  return {
    ok: true,
    data: {
      source: "islamqa.org",
      canonicalUrl,
      madhhab: entry.madhhab,
      institution: entry.institution,
      fatwaId: entry.fatwaId,
      title,
      question,
      answer,
      scholars,
      publishedAt,
      originalSourceUrl: originalSourceUrl ? decodeEntities(originalSourceUrl) : undefined,
      splitMethod,
      cleanSha256: sha256(`${title}\n\n${question}\n\n${answer}`),
      parserVersion: PARSER_VERSION,
    },
  };
}
