import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { findMatchingFatwa } from "./server/fatwaDatabase";
import { findTopicalHanafiFatwas } from "./server/hanafiFatwaArchive";
import {
  sanitizeAndVerifyAllLinks,
  verifyIslamQAUrl,
  convertBengaliDigitsToEnglish,
  getApprovedPortalInfo,
  resolveGroundingRedirect,
  isUrlOnDomains,
  type VerifiedSource,
} from "./server/linkVerifier";
import { rateLimit } from "./server/rateLimit";
import { retrieveEvidence, formatEvidenceForPrompt, loadCorpusIndex } from "./server/retrieval";
import { renderCitations, repairBengaliScript } from "./server/citations";
import {
  getPortalsForSelection,
  APPROVED_DOMAINS,
  PortalInfo,
} from "./server/madhhabPortals";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Google GenAI client
const apiKey = process.env.GEMINI_API_KEY || "";
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface SourceItem {
  title: string;
  url: string;
  questionNo?: string;
  snippet?: string;
  /** Page returned by Google Search grounding for this query (known to exist). */
  trusted?: boolean;
  /** Fatwa page from our own collected corpus (already fetched and parsed). */
  preverified?: boolean;
}

function buildSystemInstruction(selectedSources: string[], portals: PortalInfo[]): string {
  const portalBullets = portals
    .map((p) => `- ${p.name}: [${p.url}](${p.url}) (${p.madhhab})`)
    .join("\n");

  return `You are "Search Fatwa", an authoritative, generalized Islamic Knowledge and Fatwa Search Engine.
Your mission is to provide accurate, authentic, scholarly answers by synthesizing rulings from the established, verified Islamic institutions and portals designated for the user's selected school(s) or category.

USER'S SELECTED SOURCE CATEGORIES:
[${selectedSources.join(", ")}]

APPROVED BRAIN PORTALS FOR THIS INQUIRY:
${portalBullets}

CRITICAL RULES:
1. STRICT ADHERENCE TO SELECTED SCHOOL(S) / PORTALS:
   - If Hanafi is selected:
     * PRIMARY AUTHORITY & MAIN ARCHIVE: IslamQA.org Hanafi Section (https://islamqa.org/category/hanafi/).
     * You MUST primarily derive and ground your ruling from IslamQA.org's dedicated Hanafi archive.
     * You MUST cite and hyperlink the EXACT WEBPAGE article URL on https://islamqa.org/hanafi/... (e.g. [IslamQA.org Hanafi Fatwa](https://islamqa.org/hanafi/councilofulama/242247/toothpaste-while-fasting/) or [IslamQA.org](https://islamqa.org/hanafi/fatwacentre/270625/using-an-inhaler-whilst-fasting-2/)).
     * Do NOT give generic category links like https://islamqa.org/category/hanafi/ when an exact fatwa article exists.
     * Supporting secondary sources: Darul Uloom Deoband (darulifta-deoband.com), Hanafi Fiqh BD (alpha.hanafifiqh.net), Jamia Banuri Town (banuri.edu.pk), and IQA Ahmadullah (iqa.info) serve as supporting reference sources with secondary weight.
   - If Hanbali is selected:
     * PRIMARY AUTHORITY & MAIN ARCHIVE: IslamQA.info (supervised by Shaykh Muhammad Saalih al-Munajjid).
     * Synthesize rulings strictly from authentic IslamQA.info fatwas with specific fatwa numbers (e.g. Fatwa #37761) and exact links (https://islamqa.info/answers/...).
   - If Shafi'i is selected: synthesize according to the Shafi'i school using Jordan General Department of Iftaa (aliftaa.jo), ShafiiFiqh.org, and IslamQA.org (Shafi'i section).
   - If Maliki is selected: synthesize according to the Maliki school using BinBayyah.net, Maliki Fiqh Q&A (malikifiqhqa.com), Maliki Madhab (malikimadhab.org), and IslamQA.org (Maliki section).
   - If Salafi is selected: synthesize according to Quran & authentic Sunnah via IslamQA.info, Saudi Al-Ifta, and Islamweb.
   - If Bibidh (Contemporary) is selected: synthesize from IQA (Sheikh Ahmadullah - iqa.info) and Egypt's Dar Al-Ifta (dar-alifta.org - Al-Azhar tradition).
   - If Shia is selected: synthesize according to Shia jurisprudence including classical and primary Zaydi sources: Al-Urwah al-Wuthqa al-Zaydiyyah (alorwahalwuthqa.com), Imam Zaid bin Ali Cultural Foundation (hmml.org/stories/zaydi-manuscripts), and Al-Islam.org digital library.
   - If All is selected: provide a multi-school synthesis explaining the positions of the four Sunni madhhabs (Hanafi, Shafi'i, Maliki, Hanbali) and recognized scholarly sources with citations to their respective portals.

2. MANDATORY SOURCE CITATION & HYPERLINKING IN ANSWER BODY:
   - In the opening or synthesis of your answer, explicitly cite which institution/portal and webpage this ruling is derived from with an active markdown hyperlink.
     Example for Hanafi:
     "এই উত্তরটি **[ইসলামকিউএ হানাফী আর্কাইভ](https://islamqa.org/hanafi/councilofulama/242247/toothpaste-while-fasting/)**-এর প্রামাণ্য ফতোয়ার আলোকে সংকলন করা হয়েছে।"
     Or for IslamQA.info:
     "এই উত্তরটি **[IslamQA.info](https://islamqa.info)**-এর ফতোয়া নং [৩৭৭৬১](https://islamqa.info/bn/answers/37761)-এর আলোকে প্রস্তুত করা হয়েছে।"

3. ZERO TOLERANCE FOR HALLUCINATION & REAL WEBPAGE URL REQUIREMENT:
   - Do NOT invent fake rulings, non-existent Hadith attributions, or fabricate broken URLs.
   - Ground every statement strictly in authentic Islamic jurisprudence from the authorized institutions.
   - Provide the specific webpage URL of the exact fatwa/article you used, so that the user can immediately click through and verify the ruling on the original webpage.
   - NEVER link a portal homepage, a category/section listing, or a search page as a reference. Only link an exact fatwa/article page that you actually found (via search) on one of the approved portals above.
   - If you could not find an exact page for a point, name the institution in plain text WITHOUT a link. Links that are not exact, real pages on the selected portals are removed automatically.

4. STRUCTURE OF ANSWER:
   - **Direct Ruling / মূল হুকুম (Verdict Summary)**: Clear, unambiguous 1-2 sentence ruling (হালাল, হারাম, জায়েজ, না-জায়েজ, মাকরূহ, মুস্তাহাব ইত্যাদি).
   - **Evidences & Jurisprudential Explanation (দলিল ও ব্যাখ্যা)**: Relevant Quranic verses, Sahih Hadiths, and classical manuals (e.g. Radd al-Muhtar, Al-Hidayah, Al-Majmu', Al-Mughni, Al-Mudawwanah).
   - **Nuances & Conditions (শর্তাবলী ও সতর্কতা)**: Practical exceptions or conditional aspects.

5. CLICKABLE REFERENCES SECTION AT THE END:
   - Conclude every response with a dedicated references section containing live hyperlinks:
     ### তথ্যসূত্র ও ফতোয়া রেফারেন্স লিঙ্ক (Verified Sources):
     - [🔗 ইসলামকিউএ হানাফী ফতোয়া](https://islamqa.org/hanafi/...)  <- exact fatwa page URL only
   - List only exact fatwa/article pages here — never homepages or category pages.

6. LANGUAGE & TONE:
   - Answer in the user's requested language (Bengali if queried in Bengali, English if in English, Arabic if in Arabic, Urdu if in Urdu).
   - Maintain a respectful, humble, and authentic scholarly tone.`;
}

app.post("/api/ask", rateLimit, async (req, res) => {
  const { question = "", language = "bn", sources = ["all"] } = req.body || {};
  const selectedSources: string[] = Array.isArray(sources) && sources.length > 0 ? sources : ["all"];
  const portals = getPortalsForSelection(selectedSources);

  try {
    if (!question || typeof question !== "string" || !question.trim()) {
      res.status(400).json({ error: "Question cannot be empty." });
      return;
    }

    if (!apiKey) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured in the environment.",
      });
      return;
    }

    // Check if we have pre-verified real fatwas for this inquiry (if IslamQA is among sources)
    const matchingFallback = findMatchingFatwa(question, language);
    const fallbackSources = matchingFallback ? matchingFallback.sources : [];

    const languageInstruction = language
      ? `\nPlease formulate your answer primarily in ${
          language === "bn"
            ? "Bengali (বাংলা)"
            : language === "ar"
            ? "Arabic (العربية الفصحى)"
            : language === "ur"
            ? "Urdu (اردو)"
            : "English"
        }.`
      : "";

    const systemInstruction = buildSystemInstruction(selectedSources, portals);

    const portalsListForPrompt = portals
      .map((p) => `${p.name}: ${p.url}`)
      .join(", ");

    // Candidate sources initialized with the authorized portals or exact Hanafi articles
    let candidateSources: SourceItem[] = [];

    let hanafiPromptGuidance = "";
    if (selectedSources.includes("hanafi")) {
      const hanafiFatwas = findTopicalHanafiFatwas(question, language as any);
      for (const h of hanafiFatwas) {
        candidateSources.push({
          title: h.title,
          url: h.url,
          questionNo: h.questionNo,
          snippet: "IslamQA.org Hanafi Archive Exact Webpage",
        });
      }
      hanafiPromptGuidance =
        hanafiFatwas.length > 0
          ? `\nCRITICAL MANDATE FOR HANAFI SCHOOL INQUIRY:
The user selected the HANAFI school. The primary, authoritative source is IslamQA.org's Hanafi section.
Here are the exact matching verified Hanafi fatwa webpages from IslamQA.org for this inquiry:
${hanafiFatwas.map((f) => `- [${f.title}](${f.url}) -> Exact live URL: ${f.url}`).join("\n")}
You MUST ground your response primarily in the Hanafi position from IslamQA.org and explicitly cite and hyperlink these exact live article URLs in your text. Do NOT cite the general category homepage. Supporting Hanafi sources (Deoband, Banuri, Hanafi Fiqh BD, IQA) have secondary weight.`
          : `\nCRITICAL MANDATE FOR HANAFI SCHOOL INQUIRY:
The user selected the HANAFI school. Search the approved Hanafi portals (IslamQA.org Hanafi section, Darul Uloom Deoband, Hanafi Fiqh BD, Banuri Town, IQA) for the exact fatwa page on this question and cite that exact page URL. Do NOT cite category pages or homepages.`;
    }
    // Portal homepages are NOT added as references: they are only listed in the prompt
    // as the places to search. References must be exact pages found for this question.

    // Retrieve evidence passages from our own collected corpus (BM25 over pipeline/data/index)
    const retrieval = await retrieveEvidence(ai, question.trim(), selectedSources).catch((err) => {
      console.error("[retrieval] failed:", err);
      return null;
    });
    const hasEvidence = !!retrieval && retrieval.evidence.length > 0;
    if (hasEvidence) {
      // Corpus evidence replaces the keyword-matched legacy Hanafi archive
      hanafiPromptGuidance = "";
      candidateSources = [];
    }

    const evidenceInstruction = hasEvidence
      ? `

RETRIEVED EVIDENCE FROM THE SEARCH FATWA CORPUS (fatwas collected from the approved portals for the selected school(s)):

${formatEvidenceForPrompt(retrieval!)}

EVIDENCE RULES (these override any conflicting instruction above):
- Base the ruling and every factual claim ONLY on the evidence passages above. Do not add rulings, Hadith attributions, book names or numbers that are not in the passages.
- Cite each claim with the label of the passage it comes from, in square brackets at the end of the sentence: [E1], or [E1, E3] for several. Use only the labels given above, and never use a label as a word in a sentence.
- Do NOT write any URL, markdown link or references section, and no opening sentence about which portal the answer comes from: the system turns the labels into links and adds the reference list. This replaces the linking rules above.
- Present each school's position from the fatwas of that school (the madhhab is shown on each passage). If a selected school has no passage above, say plainly that no fatwa from that school was found in the corpus for this question — do not fill it in from memory.
- Translate faithfully into the answer language, keeping every condition and qualification of the original.
- If the evidence does not answer part of the question, say so instead of guessing.
- If the question asks for something specific (a date, an amount, a price, a named scholar's statement, a local event) and no passage states it, the answer is that it was not found: say so in the first sentence and give no ruling. You may add one short line pointing to related fatwas by label, clearly marked as related, but do not explain their rulings.
- Write every word in the script of the answer language. In a Bengali answer, never put letters of Tamil, Devanagari or any other Indic script inside a word.`
      : "";

    const userPrompt = `User Islamic Question:
"${question.trim()}"
${languageInstruction}

Selected Madhhabs / Source Schools: [${selectedSources.join(", ")}]
Authorized Portals to consult & cite: ${portalsListForPrompt}
${hanafiPromptGuidance}${evidenceInstruction}

${
      hasEvidence
        ? "Provide a well-structured, clear synthesis with detailed evidences and rulings, citing the evidence labels."
        : "Provide a well-structured, clear synthesis with detailed evidences, rulings, and cite authentic fatwa references with hyperlinks from the authorized portals, and conclude with a clickable References section."
    }`;

    // Free-tier friendly: lightweight Flash-Lite models only
    const modelsToTry = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
    let response: any = null;
    let lastError: any = null;
    let usedModel = modelsToTry[0];

    // 1. First attempt: grounded in corpus evidence when we have it; otherwise with Google Search grounding
    for (const model of modelsToTry) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            ...(hasEvidence ? {} : { tools: [{ googleSearch: {} }] }),
            temperature: 0.2,
          },
        });
        if (response && response.text) {
          usedModel = model;
          break;
        }
      } catch (err: any) {
        lastError = err;
        // Search tool may fail or exceed quota; continue to fallback without search tool
      }
    }

    // 2. Second attempt: without Google Search grounding tool (direct internal knowledge)
    if (!response) {
      for (const model of modelsToTry) {
        try {
          response = await ai.models.generateContent({
            model,
            contents:
              userPrompt +
              "\n\n(Synthesize from your authentic knowledge base of the authorized portals. Do not fabricate 404 links).",
            config: {
              systemInstruction,
              temperature: 0.2,
            },
          });
          if (response && response.text) {
            usedModel = model;
            break;
          }
        } catch (err: any) {
          lastError = err;
        }
      }
    }

    // If Gemini API quota exhausted, fall back to our verified archive
    if (!response) {
      if (matchingFallback) {
        const isEnglish =
          language === "en" ||
          (!language && /[a-zA-Z]{5,}/.test(question) && !/[\u0980-\u09FF]/.test(question));

        const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
          isEnglish ? matchingFallback.answerEn : matchingFallback.answerBn,
          [...candidateSources, ...matchingFallback.sources],
          [],
          isEnglish ? "en" : "bn",
          question.trim(),
          selectedSources
        );

        res.json({
          id: "ans-" + Date.now(),
          question: question.trim(),
          answer: sanitizedMarkdown,
          sources: verifiedSources,
          timestamp: Date.now(),
          model: "Search Fatwa Verified Archive",
          selectedSources,
        });
        return;
      }
      throw lastError || new Error("Failed to process question via Search Fatwa model.");
    }

    const modelText = response.text || "No response received.";
    const rawAnswerText = language === "bn" ? repairBengaliScript(modelText) : modelText;

    let answer: string;
    let answerSources: VerifiedSource[];
    if (hasEvidence) {
      // Corpus fatwas become references: the ones the answer cites, or all retrieved ones if it cites none
      ({ answer, sources: answerSources } = await renderCitations(rawAnswerText, retrieval!, language));
    } else {
      // Extract grounding sources from Google Search grounding (if present).
      // Grounding URIs are vertexaisearch redirect links, so resolve each to the real page first,
      // then keep only pages on the selected madhhab's portals.
      const selectedDomains = portals.map((p) => p.domain);
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const groundedPages = await Promise.all(
        rawChunks
          .filter((chunk: any) => chunk?.web?.uri)
          .map(async (chunk: any) => {
            const realUrl = await resolveGroundingRedirect(chunk.web.uri);
            return realUrl ? { url: realUrl, title: chunk.web.title as string | undefined } : null;
          })
      );
      for (const page of groundedPages) {
        if (!page || !isUrlOnDomains(page.url, selectedDomains)) continue;
        const match = page.url.match(/\/answers\/(\d+)/);
        candidateSources.push({
          title: page.title || `Fatwa Reference`,
          url: page.url,
          questionNo: match ? match[1] : undefined,
          trusted: true,
        });
      }

      // Extract any IslamQA.org Hanafi URLs mentioned in text
      const hanafiUrlRegex = /https?:\/\/(?:www\.)?islamqa\.org\/hanafi\/[a-zA-Z0-9\-_%/]+/gi;
      let hMatch: RegExpExecArray | null;
      while ((hMatch = hanafiUrlRegex.exec(rawAnswerText)) !== null) {
        const portalInfo = getApprovedPortalInfo(hMatch[0], language);
        candidateSources.push({
          title: portalInfo ? portalInfo.name : "IslamQA.org Hanafi Fatwa",
          url: hMatch[0],
        });
      }

      // Also extract any IslamQA.info URLs mentioned in text
      const urlRegex = /https?:\/\/(?:www\.)?islamqa\.info\/(?:[a-z]{2}\/)?answers\/(\d+)(?:\/[a-zA-Z0-9\-_%]+)?/gi;
      let urlMatch: RegExpExecArray | null;
      while ((urlMatch = urlRegex.exec(rawAnswerText)) !== null) {
        candidateSources.push({
          title: `IslamQA Fatwa #${urlMatch[1]}`,
          url: urlMatch[0],
          questionNo: urlMatch[1],
        });
      }

      // Also extract any other approved portal URLs mentioned in text
      for (const domain of APPROVED_DOMAINS) {
        if (domain === "islamqa.info") continue;
        const domainRegex = new RegExp(`https?:\\/\\/(?:[a-zA-Z0-9-_.]+\\.)?${domain.replace(/\./g, "\\.")}[a-zA-Z0-9\\-_/%#?&=.]*`, "gi");
        let dMatch: RegExpExecArray | null;
        while ((dMatch = domainRegex.exec(rawAnswerText)) !== null) {
          const foundUrl = dMatch[0].replace(/[.,;:]+$/, "");
          const portalInfo = getApprovedPortalInfo(foundUrl, language);
          candidateSources.push({
            title: portalInfo ? portalInfo.name : domain,
            url: foundUrl,
          });
        }
      }

      // Also extract any fatwa numbers quoted in text (e.g. ফতোয়া নং ৩৭৭৬১, Fatwa #37761)
      const fatwaNoRegex = /(?:IslamQA\s*)?(?:ফতোয়া|ফতোয়া|fatwa)s?(?:\s*(?:নং|নম্বর|no\.?|number|#))?\s*\**([০-৯0-9]{2,7})\**/gi;
      let fnMatch: RegExpExecArray | null;
      while ((fnMatch = fatwaNoRegex.exec(rawAnswerText)) !== null) {
        const enId = convertBengaliDigitsToEnglish(fnMatch[1]);
        candidateSources.push({
          title: `IslamQA Fatwa #${enId}`,
          url: `https://islamqa.info/answers/${enId}`,
          questionNo: enId,
        });
      }

      // CRITICAL REPAIR STEP:
      // Run all markdown text and candidate sources through real-time verification & hyperlinking
      const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
        rawAnswerText,
        candidateSources,
        fallbackSources,
        language,
        question.trim(),
        selectedSources
      );
      answer = sanitizedMarkdown;
      answerSources = verifiedSources;
    }

    res.json({
      id: "ans-" + Date.now(),
      question: question.trim(),
      answer,
      sources: answerSources,
      timestamp: Date.now(),
      model: `${usedModel} (Search Fatwa Engine)`,
      selectedSources,
      // Retrieval trace for evaluation logs (thesis Ch. 3.6): what was searched and which passages were used
      retrieval: retrieval
        ? {
            mode: hasEvidence ? "corpus" : "web-search",
            retriever: retrieval.mode,
            reranker: retrieval.reranker ?? null,
            searchQuery: retrieval.searchQuery,
            queryRewrite: retrieval.queryRewrite,
            evidence: retrieval.evidence.map((e) => ({
              label: e.label,
              chunkId: e.chunk.chunkId,
              url: e.chunk.url,
              score: Number(e.score.toFixed(4)),
              bm25: e.bm25 && { score: Number(e.bm25.score.toFixed(3)), rank: e.bm25.rank },
              dense: e.dense && { score: Number(e.dense.score.toFixed(4)), rank: e.dense.rank },
              rerank: e.rerank === undefined ? undefined : Number(e.rerank.toFixed(3)),
            })),
          }
        : { mode: "web-search" },
    });
  } catch (error: any) {
    console.error("Error processing Search Fatwa query:", error);

    // Final emergency fallback check
    const matchingFallback = findMatchingFatwa(question, language);
    if (matchingFallback) {
      const isEnglish =
        language === "en" ||
        (!language && /[a-zA-Z]{5,}/.test(question) && !/[\u0980-\u09FF]/.test(question));
      const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
        isEnglish ? matchingFallback.answerEn : matchingFallback.answerBn,
        [...portals.map((p) => ({ title: p.name, url: p.url })), ...matchingFallback.sources],
        [],
        isEnglish ? "en" : "bn",
        question.trim()
      );

      res.json({
        id: "ans-" + Date.now(),
        question: question.trim(),
        answer: sanitizedMarkdown,
        sources: verifiedSources,
        timestamp: Date.now(),
        model: "Search Fatwa Knowledge Base",
        selectedSources,
      });
      return;
    }

    let errMsg = error?.message || "Failed to process question via Search Fatwa model.";
    if (errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("quota") || errMsg.includes("429")) {
      errMsg =
        "Gemini API কোটা সাময়িকভাবে শেষ হয়েছে (Rate Limit / Quota Exceeded)। অনুগ্রহ করে কিছুক্ষণ পর পুনরায় চেষ্টা করুন।";
    }
    res.status(500).json({
      error: errMsg,
    });
  }
});

async function startServer() {
  // Vite middleware in development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  await loadCorpusIndex();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

// On Vercel the function (pipeline/build-vercel.ts) calls the app itself; the index loads on first use
if (!process.env.VERCEL) startServer();

export default app;
