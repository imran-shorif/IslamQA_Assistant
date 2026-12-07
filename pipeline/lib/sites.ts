/**
 * Per-site URL selection and page parsing for the seven approved base portals (one per group).
 * Each parser returns the same record shape as the IslamQA.org pilot so build-index.ts can read it.
 */
import { decodeEntities, htmlToText } from "./islamqaOrg";

export const SITES_PARSER_VERSION = "base-sites-parser/1";

export interface SiteConf {
  madhhab: string;
  institution: string;
  /** Picks fatwa pages out of the sitemap URL list; returns the record id or null */
  select: (url: string) => string | null;
  /** banuri.edu.pk lists nested sitemaps as URLs; those are expanded first */
  nestedSitemap?: (url: string) => boolean;
  parse: (html: string, url: string) => Parsed | null;
}

export interface Parsed {
  title: string;
  question: string;
  answer: string;
  scholars: string[];
  publishedAt?: string;
  language?: string;
  splitMethod: string;
}

const clean = (html: string) => htmlToText(html).replace(/\n{3,}/g, "\n\n").trim();
const meta = (html: string, prop: string) =>
  decodeEntities(html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`, "i"))?.[1] ?? "").trim();

/** Inner HTML of the first element whose class attribute contains `cls`, with balanced nesting. */
export function byClass(html: string, cls: string, from = 0): { inner: string; end: number } | null {
  const re = new RegExp(`<([a-z0-9]+)\\b[^>]*class="[^"]*\\b${cls.replace(/[-]/g, "\\-")}\\b[^"]*"[^>]*>`, "ig");
  re.lastIndex = from;
  const m = re.exec(html);
  if (!m) return null;
  const tag = m[1].toLowerCase();
  const open = new RegExp(`<${tag}\\b|</${tag}\\s*>`, "ig");
  open.lastIndex = m.index + m[0].length;
  let depth = 1;
  let t: RegExpExecArray | null;
  while ((t = open.exec(html)) !== null) {
    depth += t[0][1] === "/" ? -1 : 1;
    if (depth === 0) return { inner: html.slice(m.index + m[0].length, t.index), end: open.lastIndex };
  }
  return null;
}

const stripLabel = (text: string, labels: RegExp) => text.replace(labels, "").trim();

export const SITES: Record<string, SiteConf> = {
  "banuri.edu.pk": {
    madhhab: "hanafi",
    institution: "Jamia Uloom-ul-Islamia Banuri Town",
    nestedSitemap: (u) => /\/map-darulifta-\d+\.xml$/.test(u),
    select: (u) => u.match(/banuri\.edu\.pk\/readquestion\/(\d+)\//)?.[1] ?? null,
    parse(html) {
      const q = byClass(html, "fq-question");
      const a = byClass(html, "fq-answer");
      if (!q || !a) return null;
      const ref = byClass(html, "fq-ref");
      const refText = ref ? clean(ref.inner) : "";
      const date = refText.match(/(\d{2})-(\d{2})-(\d{4})/);
      return {
        title: clean(byClass(html, "fq-title")?.inner ?? "") || meta(html, "og:title"),
        question: stripLabel(clean(q.inner), /^سوال\s*/),
        answer: stripLabel(clean(a.inner), /^جواب\s*/).replace(/\n*فتویٰ نمبر[\s\S]*$/, "").trim(),
        scholars: ["Darul Ifta, Jamia Banuri Town"],
        publishedAt: date ? `${date[3]}-${date[2]}-${date[1]}` : undefined,
        language: "ur",
        splitMethod: "class",
      };
    },
  },

  "shafifiqh.org": {
    madhhab: "shafii",
    institution: "ShafiFiqh.org",
    select: (u) => u.match(/shafifiqh\.org\/Answer\/([^/]+)\/?$/i)?.[1] ?? null,
    parse(html) {
      const qi = html.indexOf("Question:</h2>");
      const ai = html.indexOf("Answer:</h2>");
      const a = ai > 0 ? byClass(html, "jet-listing-dynamic-field__content", ai) : null;
      if (!a) return null;
      const q = { inner: qi > 0 && qi < ai ? html.slice(qi + 14, ai).replace(/<h2[^>]*>[^<]*$/, "") : "" };
      const answer = clean(a.inner);
      const by = answer.match(/Answered by\s+([^\n(]+)/i)?.[1]?.trim();
      return {
        title: meta(html, "og:title"),
        question: clean(q.inner),
        answer,
        scholars: by ? [by] : [],
        publishedAt: meta(html, "article:published_time").slice(0, 10) || undefined,
        language: "en",
        splitMethod: "class",
      };
    },
  },

  "malikimadhab.org": {
    madhhab: "maliki",
    institution: "MalikiMadhab.org",
    select: (u) => u.match(/malikimadhab\.org\/learn-maliki-fiqh\/([^/]+)\/?$/)?.[1] ?? null,
    parse(html) {
      const body = byClass(html, "elementor-widget-theme-post-content");
      if (!body) return null;
      const title = decodeEntities(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, "").trim() || meta(html, "og:title");
      return {
        title,
        question: title,
        answer: clean(body.inner),
        scholars: [],
        publishedAt: meta(html, "article:published_time").slice(0, 10) || undefined,
        language: "en",
        splitMethod: "article",
      };
    },
  },

  "alifta.gov.sa": {
    madhhab: "hanbali",
    institution: "General Presidency of Scholarly Research and Ifta (Saudi Arabia)",
    // The public sitemap lists only portal pages; fatwas are served through /API/, which robots.txt disallows.
    select: () => null,
    parse: () => null,
  },

  "islamqa.info": {
    madhhab: "salafi",
    institution: "IslamQA.info",
    select: (u) => {
      const m = u.match(/islamqa\.info\/([a-z]{2,3})\/answers\/(\d+)/);
      return m ? `${m[1]}-${m[2]}` : null;
    },
    parse(html) {
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        let d: any;
        try { d = JSON.parse(m[1]); } catch { continue; }
        if (d["@type"] !== "QAPage") continue;
        const e = d.mainEntity;
        let a = e.acceptedAnswer ?? e.suggestedAnswer;
        a = Array.isArray(a) ? a[0] : a;
        if (!a?.text) return null;
        return {
          title: decodeEntities(e.name ?? ""),
          question: clean(e.text ?? ""),
          answer: clean(a.text),
          scholars: [e.author?.name ?? "IslamQA"].filter(Boolean),
          publishedAt: (e.datePublished ?? e.dateCreated ?? "").slice(0, 10) || undefined,
          language: e.inLanguage,
          splitMethod: "json-ld",
        };
      }
      return null;
    },
  },

  "dar-alifta.org": {
    madhhab: "contemporary",
    institution: "Dar al-Ifta al-Misriyyah (Egypt)",
    select: (u) => {
      const m = u.match(/dar-alifta\.org\/(en|ar)\/fatwa\/details\/(\d+)/i);
      return m ? `${m[1].toLowerCase()}-${m[2]}` : null;
    },
    parse(html, url) {
      const lang = /\/ar\//i.test(url) ? "ar" : "en";
      const qRe = lang === "ar" ? /<label>\s*السؤال:?\s*<\/label>/ : /<h4>\s*<i class="icon-question-circle"><\/i>\s*Question\s*<\/h4>\s*<\/div>/;
      const aRe = lang === "ar" ? /<label>\s*الجواب:?\s*<\/label>/ : /<h4>\s*<i class="icon-file-text"><\/i>\s*Answer\s*<\/h4>\s*<\/div>/;
      const qm = qRe.exec(html);
      const am = aRe.exec(html);
      if (!qm || !am || am.index < qm.index) return null;
      let qHtml = html.slice(qm.index + qm[0].length, am.index);
      qHtml = qHtml.replace(/<div class="heading-block[\s\S]*$/, "");
      let aHtml = html.slice(am.index + am[0].length);
      const stop = aHtml.search(/<div class="(clear|si-share|share)|<a class="twitter"|<div class="[^"]*social/);
      if (stop > 0) aHtml = aHtml.slice(0, stop);
      const title = meta(html, "og:title") || decodeEntities(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, "").trim();
      const date = html.match(/icon-calendar3"><\/i><\/span>\s*([^<]+)</)?.[1]?.trim();
      const by = html.match(/icon-user"><\/i><\/span>\s*([^<]+)</)?.[1]?.trim();
      return {
        title,
        question: clean(qHtml),
        answer: clean(aHtml),
        scholars: by ? [by] : ["Dar al-Ifta al-Misriyyah"],
        publishedAt: date,
        language: lang,
        splitMethod: "heading",
      };
    },
  },

  "alorwahalwuthqa.com": {
    madhhab: "shia",
    institution: "Al-Orwah al-Wuthqa (Zaydi)",
    select: (u) => {
      const m = u.match(/alorwahalwuthqa\.com\/(en\/)?fatwa\/([^/]+)\/?$/);
      return m ? `${m[1] ? "en" : "ar"}-${decodeURIComponent(m[2])}` : null;
    },
    parse(html, url) {
      const q = byClass(html, "fatwa-question-text");
      const a = byClass(html, "fatwa-answer-text");
      if (!q || !a) return null;
      const bar = byClass(html, "fatwa-meta-bar");
      const barText = bar ? clean(bar.inner) : "";
      const no = barText.match(/(?:Fatwa No|رقم الفتوى)\s*:?\s*(\d+)/)?.[1];
      const date = barText.match(/(\d{4})\/(\d{2})\/(\d{2})/);
      const by = barText.match(/(?:Answered by|المجيب|أجاب عنها)\s*:?\s*([^\n]+)/)?.[1]?.trim();
      return {
        title: clean(byClass(html, "fatwa-main-title")?.inner ?? "").split("\n")[0] || meta(html, "og:title"),
        question: stripLabel(clean(q.inner), /^(Question|السؤال)\s*:?\s*/),
        answer: clean(a.inner),
        scholars: by ? [by] : [],
        publishedAt: date ? `${date[1]}-${date[2]}-${date[3]}` : undefined,
        language: /\/en\//.test(url) ? "en" : "ar",
        splitMethod: no ? `class(fatwa ${no})` : "class",
      };
    },
  },
};
