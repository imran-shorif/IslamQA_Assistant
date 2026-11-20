import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { findMatchingFatwa } from "./server/fatwaDatabase";
import { findTopicalHanafiFatwas } from "./server/hanafiFatwaArchive";
import {
  sanitizeAndVerifyAllLinks,
  resolveGroundingChunks,
  convertBengaliDigitsToEnglish,
  getApprovedPortalInfo,
  cleanRawUrl,
  RawCandidateSource,
} from "./server/linkVerifier";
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

function buildSearchDomainHint(selectedSources: string[], portals: PortalInfo[]): string {
  if (selectedSources.includes("hanafi") && !selectedSources.includes("all")) {
    return "site:islamqa.org/hanafi (primary), or supporting Hanafi archives: darulifta-deoband.com, banuri.edu.pk, hanafifiqh.net, iqa.info";
  }
  if (selectedSources.includes("hanbali") && !selectedSources.includes("all")) {
    return "site:islamqa.info (primary), site:islamqa.org/hanbali, site:alifta.gov.sa, site:hanbalifiqhqa.com";
  }
  if (selectedSources.includes("salafi") && !selectedSources.includes("all")) {
    return "site:islamqa.info (primary), site:alifta.gov.sa, site:islamweb.net";
  }
  if (selectedSources.includes("shafeyi") && !selectedSources.includes("all")) {
    return "site:islamqa.org/shafii, site:shafifiqh.org, site:aliftaa.jo";
  }
  if (selectedSources.includes("maliki") && !selectedSources.includes("all")) {
    return "site:islamqa.org/maliki, site:malikifiqhqa.com, site:binbayyah.net";
  }
  if (selectedSources.includes("bibidh") && !selectedSources.includes("all")) {
    return "site:iqa.info, site:dar-alifta.org";
  }
  if (selectedSources.includes("shia") && !selectedSources.includes("all")) {
    return "site:al-islam.org, site:alorwahalwuthqa.com";
  }
  const topDomains = Array.from(new Set(portals.map((p) => p.domain))).slice(0, 8);
  return topDomains.map((d) => `site:${d}`).join(", ");
}

function buildSystemInstruction(selectedSources: string[], portals: PortalInfo[]): string {
  const portalBullets = portals
    .map((p) => `- ${p.name}: ${p.domain} (${p.madhhab})`)
    .join("\n");

  const searchHint = buildSearchDomainHint(selectedSources, portals);

  return `You are "Search Fatwa", an authoritative Islamic Knowledge and Fatwa Search Engine.
Your mission is to provide accurate, authentic, scholarly answers grounded strictly in verified rulings from the authorized Islamic institutions designated for the user's selected school(s).

USER'S SELECTED SOURCE CATEGORIES:
[${selectedSources.join(", ")}]

AUTHORIZED INSTITUTIONS FOR THIS INQUIRY:
${portalBullets}

LIVE GOOGLE SEARCH TARGETS:
${searchHint}

CRITICAL ANTI-HALLUCINATION & ACCURACY RULES:
1. STRICT ADHERENCE TO SELECTED SCHOOL(S):
   - If Hanafi is selected:
     * PRIMARY AUTHORITY: IslamQA.org Hanafi Section (islamqa.org/hanafi/).
     * Actively use Google Search targeting \`site:islamqa.org/hanafi\` for the user's exact topic.
     * Supporting secondary sources (darulifta-deoband.com, hanafifiqh.net, banuri.edu.pk, iqa.info) have secondary weight.
   - If Hanbali is selected:
     * PRIMARY AUTHORITY: IslamQA.info (islamqa.info) and IslamQA.org Hanbali section (islamqa.org/hanbali/).
     * Actively use Google Search targeting \`site:islamqa.info\` for the user's exact topic.
   - If Shafi'i is selected: synthesize strictly according to the Shafi'i school using islamqa.org/shafii, shafifiqh.org, and aliftaa.jo.
   - If Maliki is selected: synthesize strictly according to the Maliki school using islamqa.org/maliki, malikifiqhqa.com, and binbayyah.net.
   - If Salafi is selected: synthesize according to Quran & authentic Sunnah via islamqa.info, alifta.gov.sa, and islamweb.net.
   - If Bibidh (Contemporary) is selected: synthesize from iqa.info (Sheikh Ahmadullah) and dar-alifta.org (Al-Azhar tradition).
   - If Shia is selected: synthesize from al-islam.org and alorwahalwuthqa.com.
   - If All is selected: provide a balanced, accurate multi-school synthesis explaining the positions of the four Sunni madhhabs (Hanafi, Shafi'i, Maliki, Hanbali) and recognized scholars, using Google Search on islamqa.info and islamqa.org for the user's exact topic.

2. ABSOLUTE ZERO HALLUCINATION OF LINKS, FATWA NUMBERS, OR UNRELATED SOURCES:
   - NEVER invent, guess, or reconstruct a URL slug or a Fatwa number from memory.
   - ONLY include a URL or Fatwa number if it explicitly appeared in your live Google Search results or in the verified references provided in this prompt AND directly answers the user's exact question.
   - NEVER cite a fatwa or webpage from an unrelated topic (for example, never cite a fasting/prayer/zakat article when the user asked about divorce/marriage/business).
   - Do NOT invent fake URLs on darulifta-deoband.com, banuri.edu.pk, islamqa.org, or islamqa.info. If Google Search does not return an exact article URL for the question, simply write the authentic scholarly answer clearly WITHOUT inventing fake URLs or a fake References list — the system automatically attaches verified live links from Google Search grounding.

3. STRUCTURE OF ANSWER:
   - **Direct Ruling / মূল হুকুম (Verdict Summary)**: Clear, unambiguous 1-2 sentence ruling (হালাল, হারাম, জায়েজ, না-জায়েজ, মাকরূহ, মুস্তাহাব ইত্যাদি).
   - **Evidences & Jurisprudential Explanation (দলিল ও ব্যাখ্যা)**: Authentic Quranic verses (with exact Surah & Ayah), Sahih Hadiths (with book reference), and recognized classical fiqh manuals (e.g., Radd al-Muhtar, Al-Hidayah, Al-Majmu', Al-Mughni, Al-Mudawwanah).
   - **Nuances & Conditions (শর্তাবলী ও সতর্কতা)**: Practical exceptions, conditions, or scholarly differences where relevant.

4. LANGUAGE & TONE:
   - Answer thoroughly in the user's requested language (Bengali if requested in Bengali, English if English, Arabic if Arabic, Urdu if Urdu).
   - Maintain a respectful, accurate, humble scholarly tone. Do NOT add a fabricated References/Sources footer with guessed URLs.`;
}

app.post("/api/ask", async (req, res) => {
  const { question = "", language = "bn", sources = ["all"] } = req.body || {};
  const selectedSources: string[] = Array.isArray(sources) && sources.length > 0 ? sources : ["all"];
  const portals = getPortalsForSelection(selectedSources);
  const langKey: "bn" | "en" | "ar" | "ur" =
    language === "ar" ? "ar" : language === "ur" ? "ur" : language === "en" ? "en" : "bn";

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

    const trimmedQuestion = question.trim();

    // Check if we have a pre-verified exact match in fallback database (used only on API outage or exact match)
    const matchingFallback = findMatchingFatwa(trimmedQuestion, language);
    const fallbackSources = matchingFallback ? matchingFallback.sources : [];

    const languageInstruction = `\nPlease formulate your answer primarily in ${
      langKey === "bn"
        ? "Bengali (বাংলা)"
        : langKey === "ar"
        ? "Arabic (العربية الفصحى)"
        : langKey === "ur"
        ? "Urdu (اردو)"
        : "English"
    }.`;

    const systemInstruction = buildSystemInstruction(selectedSources, portals);
    const searchHint = buildSearchDomainHint(selectedSources, portals);

    // IMPORTANT: Never pre-fill candidateSources with generic portal homepages!
    // Only add exact verified topical matches (if any genuinely match the user's exact question).
    const candidateSources: RawCandidateSource[] = [];

    let hanafiPromptGuidance = "";
    if (selectedSources.includes("hanafi") && !selectedSources.includes("all")) {
      const hanafiFatwas = findTopicalHanafiFatwas(trimmedQuestion, langKey);
      if (hanafiFatwas.length > 0) {
        for (const h of hanafiFatwas) {
          candidateSources.push({
            title: h.title,
            url: h.url,
            questionNo: h.questionNo,
          });
        }
        hanafiPromptGuidance = `\nVERIFIED MATCHING HANAFI ARCHIVE ARTICLES (exact live URLs on IslamQA.org):
${hanafiFatwas.map((f) => `- [${f.title}](${f.url})`).join("\n")}
Use these verified articles alongside live Google Search results on site:islamqa.org/hanafi.`;
      } else {
        hanafiPromptGuidance = `\nSEARCH INSTRUCTION FOR HANAFI SCHOOL:
Use Google Search with queries targeting \`site:islamqa.org/hanafi\` for the exact topic of the user's question ("${trimmedQuestion}") to find real, directly relevant Hanafi fatwa articles. Do NOT guess or fabricate any URL.`;
      }
    }

    const userPrompt = `User Islamic Question:
"${trimmedQuestion}"
${languageInstruction}

Selected Madhhabs / Source Schools: [${selectedSources.join(", ")}]
Search Priority Domains: ${searchHint}
${hanafiPromptGuidance}

Instructions:
1. You MUST invoke the Google Search tool before answering. Translate the user's topic into clear English search keywords and search specifically with \`site:\` operators targeting the Search Priority Domains above (for example, for Hanafi always search \`site:islamqa.org/hanafi <english topic keywords>\`; for Hanbali/Salafi always search \`site:islamqa.info <english topic keywords>\`; for All search \`site:islamqa.info\` and \`site:islamqa.org\`).
2. Provide a clear, authentic, well-structured answer in the user's requested language directly addressing the user's question with Quranic, Hadith, and classical fiqh evidences grounded in the search results.
3. NEVER invent or guess URLs or Fatwa numbers from memory.`;

    // Optimal model pipeline: fast grounded search with strict timeout
    const modelsToTry = ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];
    let response: any = null;
    let lastError: any = null;
    let usedModel = modelsToTry[0];

    // 1. First attempt: with Google Search grounding tool to retrieve REAL live fatwa webpages
    for (const model of modelsToTry) {
      try {
        const config: Record<string, any> = {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        };
        if (model.startsWith("gemini-4-")) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        } else {
          config.temperature = 0.1;
        }
        const candidate: any = await Promise.race([
          ai.models.generateContent({
            model,
            contents: userPrompt,
            config,
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("Grounded call timed out")), 20000)),
        ]);
        if (candidate && typeof candidate.text === "string" && candidate.text.trim().length > 0) {
          response = candidate;
          usedModel = model;
          break;
        }
      } catch (err: any) {
        lastError = err;
      }
    }

    // 2. Second attempt: without Google Search grounding tool (direct scholarly knowledge, zero fake links)
    if (!response) {
      for (const model of modelsToTry) {
        try {
          const config: Record<string, any> = {
            systemInstruction,
          };
          if (model.startsWith("gemini-4-")) {
            config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          } else {
            config.temperature = 0.1;
          }
          const candidate: any = await Promise.race([
            ai.models.generateContent({
              model,
              contents:
                userPrompt +
                "\n\n(Answer from authentic Islamic jurisprudence. Do NOT write or guess any URLs or fatwa numbers).",
              config,
            }),
            new Promise((_, reject) => setTimeout(() => reject(new Error("Fallback call timed out")), 20000)),
          ]);
          if (candidate && typeof candidate.text === "string" && candidate.text.trim().length > 0) {
            response = candidate;
            usedModel = model;
            break;
          }
        } catch (err: any) {
          lastError = err;
        }
      }
    }

    // If Gemini API is unavailable/exhausted, fall back to our verified archive ONLY if exact topic matched
    if (!response) {
      if (matchingFallback) {
        const isEnglish =
          language === "en" ||
          (!language && /[a-zA-Z]{5,}/.test(trimmedQuestion) && !/[\u0980-\u09FF]/.test(trimmedQuestion));

        const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
          isEnglish ? matchingFallback.answerEn : matchingFallback.answerBn,
          [...candidateSources, ...matchingFallback.sources],
          [],
          isEnglish ? "en" : "bn",
          trimmedQuestion,
          selectedSources
        );

        res.json({
          id: "ans-" + Date.now(),
          question: trimmedQuestion,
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

    const rawAnswerText = response.text.trim();

    // CRITICAL: Resolve real destination URLs from Google Search Grounding redirect chunks in parallel!
    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundedSources = await resolveGroundingChunks(rawChunks, selectedSources, langKey);
    for (const gs of groundedSources) {
      candidateSources.push({
        title: gs.title,
        url: gs.url,
        questionNo: gs.questionNo,
        fromGrounding: true,
      });
    }

    // Also collect any URLs explicitly mentioned in the answer text (EVERY ONE will be live HTTP-verified!)
    const allUrlsInTextRegex = /https?:\/\/[^\s)<>"']+/gi;
    let uMatch: RegExpExecArray | null;
    while ((uMatch = allUrlsInTextRegex.exec(rawAnswerText)) !== null) {
      const cleaned = cleanRawUrl(uMatch[0]);
      if (!cleaned || cleaned.includes("vertexaisearch.cloud.google.com")) continue;
      if (APPROVED_DOMAINS.some((d) => cleaned.toLowerCase().includes(d))) {
        const portalInfo = getApprovedPortalInfo(cleaned, langKey);
        const qMatch = cleaned.match(/\/answers\/(\d+)/i);
        candidateSources.push({
          title: portalInfo ? portalInfo.name : undefined,
          url: cleaned,
          questionNo: qMatch ? qMatch[1] : undefined,
          fromGrounding: false,
        });
      }
    }

    // Also check explicit fatwa numbers quoted in text (ONLY explicit "Fatwa #12345" / "ফতোয়া নং ১২৩৪৫")
    if (!(selectedSources.includes("hanafi") && !selectedSources.includes("all"))) {
      const fatwaNoRegex = /(?:IslamQA(?:\.info)?\s*)?(?:ফতোয়া|ফতোয়া|fatwa)\s*(?:নং|নম্বর|no\.?|number|#)\s*\**([০-৯0-9]{3,7})\**/gi;
      let fnMatch: RegExpExecArray | null;
      while ((fnMatch = fatwaNoRegex.exec(rawAnswerText)) !== null) {
        const enId = convertBengaliDigitsToEnglish(fnMatch[1]);
        candidateSources.push({
          title: `IslamQA Fatwa #${enId}`,
          url: `https://islamqa.info/en/answers/${enId}`,
          questionNo: enId,
          fromGrounding: false,
        });
      }
    }

    // CRITICAL VERIFICATION STEP:
    // Live-verify every URL via HTTP GET, strip broken/404/off-topic hyperlinks,
    // and attach ONLY verified, live, topically relevant sources!
    const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
      rawAnswerText,
      candidateSources,
      fallbackSources,
      langKey,
      trimmedQuestion,
      selectedSources
    );

    res.json({
      id: "ans-" + Date.now(),
      question: trimmedQuestion,
      answer: sanitizedMarkdown,
      sources: verifiedSources,
      timestamp: Date.now(),
      model: `${usedModel} (Search Fatwa Engine)`,
      selectedSources,
    });
  } catch (error: any) {
    console.error("Error processing Search Fatwa query:", error);

    const matchingFallback = findMatchingFatwa(question || "", language);
    if (matchingFallback) {
      const isEnglish =
        language === "en" ||
        (!language && /[a-zA-Z]{5,}/.test(question) && !/[\u0980-\u09FF]/.test(question));
      const { sanitizedMarkdown, verifiedSources } = await sanitizeAndVerifyAllLinks(
        isEnglish ? matchingFallback.answerEn : matchingFallback.answerBn,
        matchingFallback.sources,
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
