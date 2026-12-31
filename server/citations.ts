import type { RetrievalResult } from "./retrieval";
import {
  MODEL_REFERENCE_SECTION_REGEX,
  cleanIslamQATitle,
  normalizeUrlForCompare,
  verifyIslamQAUrl,
  type VerifiedSource,
} from "./linkVerifier";

type Lang = "bn" | "en" | "ar" | "ur";

/** First digit (zero) of each language's numerals */
const ZERO: Record<Lang, number> = { bn: 0x9e6, en: 0x30, ar: 0x660, ur: 0x6f0 };
const REFERENCES_HEADING: Record<Lang, string> = {
  bn: "সরাসরি ফতোয়া রেফারেন্স ও তথ্যসূত্র লিঙ্ক (Verified Sources)",
  en: "Verified Fatwa References",
  ar: "مراجع وروابط الفتاوى المعتمدة",
  ur: "مستند حوالہ جات و فتاویٰ لنکس",
};

const numeral = (n: number, lang: Lang) =>
  String(n).replace(/\d/g, (d) => String.fromCodePoint(ZERO[lang] + Number(d)));

/**
 * The model sometimes slips letters of a sister script into a Bengali word ("মুহতார்"). The Indic
 * Unicode blocks share one layout, so such a letter maps to the Bengali letter at the same offset.
 * The danda (। ॥) is shared punctuation and stays.
 */
export function repairBengaliScript(text: string): string {
  const mapped = text.replace(/[\u0900-\u0963\u0966-\u097F\u0A00-\u0D7F]+/g, (run) =>
    Array.from(run, (ch) => {
      const bengali = String.fromCodePoint(0x980 + (ch.codePointAt(0)! & 0x7f));
      return /\p{Script=Bengali}/u.test(bengali) ? bengali : ch;
    }).join("") + "\u0000"
  );
  // Those scripts write a vowel-less final consonant with a virama; Bengali does not
  return mapped.replace(/\u09CD\u0000(?![\p{L}\p{M}])/gu, "").replace(/\u0000/g, "");
}

const LABEL = String.raw`(?<![A-Za-z0-9])E[0-9০-৯]{1,2}(?![A-Za-z0-9০-৯])(?:\s*(?:ফতোয়া|ফতোয়া|fatwa|فتوى|فتویٰ)(?![\p{L}\p{M}]))?`;
const LABEL_GROUP = new RegExp(
  String.raw`(\\?[\[(]\s*)?(${LABEL}(?:\s*(?:,|،|;|؛|&|এবং|ও|and|و|اور)?\s*${LABEL})*)(\s*\\?[\])])?`,
  "giu"
);
const labelsIn = (s: string) =>
  Array.from(s.matchAll(/(?<![A-Za-z0-9])E([0-9০-৯]{1,2})(?![A-Za-z0-9০-৯])/gi), (m) =>
    "E" + m[1].replace(/[০-৯]/g, (d) => String(d.codePointAt(0)! - ZERO.bn))
  );

/**
 * Turns the model's evidence labels ([E1, E3]) into numbered links to the exact fatwa pages, and adds
 * the matching numbered reference list. The model never has to copy a URL, so a citation cannot break.
 */
export async function renderCitations(
  rawAnswer: string,
  retrieval: Pick<RetrievalResult, "evidence" | "fatwas">,
  language: string
): Promise<{ answer: string; sources: VerifiedSource[] }> {
  const lang: Lang = language === "en" || language === "ar" || language === "ur" ? language : "bn";

  // One page per fatwa. islamqa.info has the same fatwa in several languages: prefer the answer's.
  const fatwaKey = (url: string) => {
    const no = url.match(/islamqa\.info\/(?:[a-z]{2}\/)?answers\/(\d+)/i)?.[1];
    return no ? `islamqa.info#${no}` : normalizeUrlForCompare(url);
  };
  const pages = new Map<string, VerifiedSource>();
  await Promise.all(
    retrieval.fatwas.map(async (f) => {
      const no = f.fatwaId.replace(/^[a-z]{2}-/, "");
      const page: VerifiedSource = {
        title: cleanIslamQATitle(f.title) || f.title,
        url: f.url,
        questionNo: /^\d+$/.test(no) ? no : undefined,
        verified: true,
      };
      const key = fatwaKey(f.url);
      pages.set(key, page);
      if (key.startsWith("islamqa.info#") && !f.url.includes(`/${lang}/`)) {
        const local = await verifyIslamQAUrl(f.url, lang).catch(() => null);
        if (local?.valid && local.canonicalUrl?.includes(`/${lang}/`)) {
          pages.set(key, { ...page, url: local.canonicalUrl, title: local.title || page.title });
        }
      }
    })
  );
  const keyByLabel = new Map(retrieval.evidence.map((e) => [e.label, fatwaKey(e.chunk.url)] as const));

  // Finished pieces are parked so that later passes cannot touch them
  const parked: { keys: string[]; text?: string }[] = [];
  const park = (keys: string[], text?: string) => `\u0001${parked.push({ keys, text }) - 1}\u0002`;
  const known = (labels: string[]) =>
    Array.from(new Set(labels.map((l) => keyByLabel.get(l)).filter((k): k is string => !!k)));

  let text = lang === "bn" ? repairBengaliScript(rawAnswer) : rawAnswer;

  // The reference list is ours; the model's own list, if any, closes the answer
  const modelList = text.match(MODEL_REFERENCE_SECTION_REGEX);
  if (modelList && modelList.index! > text.length / 2) text = text.slice(0, modelList.index);
  text = text.trimEnd().replace(/\n\s*(?:-{3,}|\*{3,})$/, "").trimEnd();

  // Links the model wrote anyway: keep those to an evidence page, reduce the others to their text
  text = text.replace(/\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\(([^()\s]*)\)/g, (_, label: string, target: string) => {
    const key = fatwaKey(target);
    const keys = pages.has(key) ? [key] : known(labelsIn(`${target} ${label}`));
    if (labelsIn(label).length > 0) return keys.length ? park(keys) : "";
    return keys.length ? park([keys[0]], label) : label;
  });
  text = text.replace(/\]\(https?:[^\s()\[\]]*\]/g, "]"); // a link that was never closed
  text = text.replace(/https?:\/\/[^\s<>()\[\]*]+/g, (url) => {
    const key = fatwaKey(url.replace(/[.,;:।]+$/, ""));
    return pages.has(key) ? park([key]) : "";
  });

  text = text.replace(/(E[0-9০-৯]{1,2})\s*\]\s*\[\s*(?=E[0-9০-৯])/gi, "$1, ");
  text = text.replace(LABEL_GROUP, (whole, open = "", group: string, close = "") => {
    const keys = known(labelsIn(group));
    if (keys.length) return (open && !close ? open : "") + park(keys) + (close && !open ? close : "");
    return open && close ? "" : whole;
  });

  // Join neighbouring citations ("[ (1), (2) ]" becomes "(1, 2)")
  const isCitation = (i: string) => parked[Number(i)].text === undefined;
  for (let before = ""; before !== text; ) {
    before = text;
    text = text.replace(/\u0001(\d+)\u0002[ \t]*[,،;]?[ \t]*\u0001(\d+)\u0002/g, (whole, a, b) =>
      isCitation(a) && isCitation(b)
        ? park(Array.from(new Set([...parked[Number(a)].keys, ...parked[Number(b)].keys])))
        : whole
    );
  }
  text = text.replace(/\\?[\[(]\s*\u0001(\d+)\u0002\s*\\?[\])]/g, (whole, i) => (isCitation(i) ? `\u0001${i}\u0002` : whole));

  // Number the fatwas in the order in which the answer cites them
  const order: string[] = [];
  text = text.replace(/\u0001(\d+)\u0002/g, (_, i) => {
    const { keys, text: label } = parked[Number(i)];
    for (const k of keys) if (!order.includes(k)) order.push(k);
    if (label !== undefined) return `[${label}](${pages.get(keys[0])!.url})`;
    return `(${keys
      .map((k) => order.indexOf(k) + 1)
      .sort((a, b) => a - b)
      .map((n) => `[${numeral(n, lang)}](${pages.get(order[n - 1])!.url})`)
      .join(", ")})`;
  });

  // An answer without citations (e.g. "not found") still shows what was retrieved
  const sources = (order.length ? order : Array.from(pages.keys())).map((k) => pages.get(k)!);
  const list = sources
    .map((s, i) => `${numeral(i + 1, lang)}. 📄 **[${s.title.replace(/([\[\]])/g, "\\$1")}](${s.url})**\n   *${s.url}*`)
    .join("\n\n");
  return { answer: `${text}\n\n---\n\n### 📚 ${REFERENCES_HEADING[lang]}\n\n${list}`, sources };
}
