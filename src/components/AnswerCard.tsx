import React, { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, Check, Share2, ZoomIn, ZoomOut } from "lucide-react";
import {
  WhatsAppIcon,
  FacebookIcon,
  XTwitterIcon,
  TelegramIcon,
} from "./SocialIcons";
import { QnAResponse } from "../types";
import { SourceCard } from "./SourceCard";
import { translations, Language } from "../data/translations";
import { schoolNamesById } from "../lib/schoolName";

interface AnswerCardProps {
  data: QnAResponse;
  language?: Language;
}

function modelName(model: string): string {
  if (model.includes("gemini-4-argon")) return "Gemini 4 Argon";
  if (model.includes("gemini-3.8-flash")) return "Gemini 3.8 Flash";
  if (model.includes("gemini-3.1-flash-lite")) return "Gemini 3.1 Flash Lite";
  return model.replace(/\s*\([^)]*\)\s*$/, "");
}

export const AnswerCard: React.FC<AnswerCardProps> = ({ data, language = "bn" }) => {
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState<"normal" | "large">("normal");
  const t = translations[language] || translations.bn;

  // Clean text preparation
  const cleanSummary = data.answer
    .replace(/###?\s+/g, "")
    .replace(/\*\*/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/_{1,2}/g, "")
    .trim();

  const shortSummary = cleanSummary.length > 260
    ? cleanSummary.slice(0, 257) + "..."
    : cleanSummary;


  const appUrl = typeof window !== "undefined" ? window.location.href : "https://search-fatwa.vercel.app";
  const sourceUrl = data.sources[0]?.url || appUrl;

  const getShareLabels = () => {
    if (language === "ar") {
      return {
        q: "السؤال",
        a: "الجواب (ملخص Search Fatwa)",
        ref: "مراجع وروابط الفتاوى المباشرة",
        title: `فتوى إسلامية: ${data.question}`,
      };
    }
    if (language === "ur") {
      return {
        q: "سوال",
        a: "جواب (خلاصہ Search Fatwa)",
        ref: "مستند فتاویٰ لنکس و حوالہ جات",
        title: `اسلامی فتویٰ: ${data.question}`,
      };
    }
    if (language === "en") {
      return {
        q: "Question",
        a: "Answer (Search Fatwa Summary)",
        ref: "Fatwa References",
        title: `Islamic Fatwa: ${data.question}`,
      };
    }
    return {
      q: "প্রশ্ন",
      a: "উত্তর (Search Fatwa সারসংক্ষেপ)",
      ref: "সরাসরি ফতোয়া রেফারেন্স",
      title: `ইসলামিক ফতোয়া: ${data.question}`,
    };
  };

  const labels = getShareLabels();

  const formattedShareText = `${labels.q}: ${data.question}\n\n${labels.a}:\n${cleanSummary}\n\n${labels.ref}:\n${data.sources.map((s) => s.url).join("\n") || sourceUrl}\n\nSearch Fatwa: ${appUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedShareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const handleShareWhatsApp = () => {
    const waText = `*${labels.q}:* ${data.question}\n\n*${labels.a}:* ${shortSummary}\n\n*${labels.ref}:* ${sourceUrl}\n\n*Search Fatwa:* ${appUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`, "_blank", "noopener,noreferrer");
  };

  const handleShareFacebook = () => {
    const quoteText = `${labels.q}: ${data.question}\n\n${shortSummary}`;
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(sourceUrl)}&quote=${encodeURIComponent(quoteText)}`;
    window.open(fbUrl, "_blank", "noopener,noreferrer");
  };

  const handleShareTelegram = () => {
    const tgText = `${labels.q}: ${data.question}\n\n${labels.a}: ${shortSummary}`;
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(sourceUrl)}&text=${encodeURIComponent(tgText)}`;
    window.open(tgUrl, "_blank", "noopener,noreferrer");
  };

  const handleShareX = () => {
    const tweetText = `${labels.q}: ${data.question}\n\n${labels.a}: ${shortSummary.slice(0, 130)}...`;
    const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(sourceUrl)}`;
    window.open(xUrl, "_blank", "noopener,noreferrer");
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: labels.title,
          text: formattedShareText,
          url: sourceUrl,
        });
      } catch (err: any) {
        if (err.name !== "AbortError") {
          handleCopy();
        }
      }
    } else {
      handleCopy();
    }
  };

  const hasNativeShare = typeof navigator !== "undefined" && !!navigator.share;

  const shareTargets = [
    { name: "WhatsApp", onClick: handleShareWhatsApp, Icon: WhatsAppIcon, color: "text-[#1da851]" },
    { name: "Facebook", onClick: handleShareFacebook, Icon: FacebookIcon, color: "text-[#1877F2]" },
    { name: "Telegram", onClick: handleShareTelegram, Icon: TelegramIcon, color: "text-[#229ED9]" },
    { name: "X", onClick: handleShareX, Icon: XTwitterIcon, color: "" },
  ];

  const chosenSchools =
    data.selectedSources && data.selectedSources.length > 0 && !data.selectedSources.includes("all")
      ? schoolNamesById(data.selectedSources, language)
      : null;

  const toolButton =
    "inline-flex items-center gap-2 h-10 px-3 rounded-lg text-[15px] text-sage-600 dark:text-sage-300 hover:bg-sage-100 dark:hover:bg-sage-800 transition-colors";

  return (
    <article
      id={`answer-${data.id}`}
      className="scroll-mt-20 bg-white dark:bg-sage-900 border border-sage-200 dark:border-sage-750 rounded-2xl"
    >
      <header className="px-5 sm:px-10 pt-6 sm:pt-9">
        <h2 dir="auto" className="display text-2xl sm:text-[2rem] break-words max-w-3xl">{data.question}</h2>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-sage-500 dark:text-sage-400">
          {chosenSchools && <span>{chosenSchools}</span>}
          {data.model && <span dir="ltr">{modelName(data.model)}</span>}
          <time dateTime={new Date(data.timestamp).toISOString()}>
            {new Date(data.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </time>
        </p>

        <div className="mt-4 -mx-3 flex flex-wrap items-center gap-1 pb-3">
          <button onClick={handleCopy} className={toolButton} title={t.ansCopyFullAnswer}>
            {copied ? <Check className="w-4 h-4 text-brand-600 dark:text-brand-300" /> : <Copy className="w-4 h-4" />}
            {copied ? t.ansCopySuccess : t.ansCopyBtn}
          </button>
          <button
            onClick={() => setFontSize(fontSize === "normal" ? "large" : "normal")}
            aria-pressed={fontSize === "large"}
            className={toolButton}
          >
            {fontSize === "normal" ? <ZoomIn className="w-4 h-4" /> : <ZoomOut className="w-4 h-4" />}
            {fontSize === "normal" ? t.ansLargeFont : t.ansNormalFont}
          </button>
        </div>
      </header>

      <div
        className={`mx-5 sm:mx-10 pt-6 border-t border-sage-200 dark:border-sage-800 ${
          fontSize === "large" ? "text-xl leading-loose" : "text-[17px] sm:text-lg leading-[1.8]"
        }`}
      >
        <div dir="auto" className="max-w-[72ch] break-words">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => <h3 className="display text-2xl mt-8 first:mt-0 mb-3">{children}</h3>,
              h2: ({ children }) => <h3 className="display text-2xl mt-8 first:mt-0 mb-3">{children}</h3>,
              h3: ({ children }) => (
                <h4 className="text-[1.15em] font-semibold text-brand-700 dark:text-brand-200 mt-7 first:mt-0 mb-2">
                  {children}
                </h4>
              ),
              p: ({ children }) => <p className="mb-4">{children}</p>,
              ul: ({ children }) => (
                <ul className="list-disc ps-6 mb-4 space-y-2 marker:text-brass-500">{children}</ul>
              ),
              ol: ({ children }) => (
                <ol className="list-decimal ps-6 mb-4 space-y-2 marker:text-brass-600 dark:marker:text-brass-400">{children}</ol>
              ),
              blockquote: ({ children }) => (
                <blockquote className="my-5 rounded-xl bg-brand-50 dark:bg-brand-950 px-5 py-4 [&>p:last-child]:mb-0">
                  {children}
                </blockquote>
              ),
              hr: () => <hr className="my-6 border-sage-200 dark:border-sage-800" />,
              table: ({ children }) => (
                <div className="mb-4 overflow-x-auto">
                  <table className="w-full text-[0.95em] [&_td]:border-t [&_td]:border-sage-200 dark:[&_td]:border-sage-800 [&_td]:p-2 [&_th]:p-2 [&_th]:text-start">
                    {children}
                  </table>
                </div>
              ),
              a: ({ href, children }) => (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-600 dark:text-brand-300 font-medium underline decoration-brand-300 dark:decoration-brand-600 decoration-1 underline-offset-4 hover:decoration-current"
                >
                  {children}
                </a>
              ),
              strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
            }}
          >
            {data.answer}
          </Markdown>
        </div>
      </div>

      {/* Only exact, verified fatwa pages; hidden when none were found (the answer then says so) */}
      {data.sources.length > 0 && (
        <section className="mx-5 sm:mx-10 mt-6 pt-6 border-t border-sage-200 dark:border-sage-800">
          <h3 className="display text-xl sm:text-2xl">{t.ansDirectSourcesTitle}</h3>
          <p className="mt-1.5 text-[15px] text-sage-600 dark:text-sage-300 max-w-2xl leading-relaxed">
            {t.ansSourcesIntro}
          </p>
          <ol className="mt-3">
            {data.sources.map((src, idx) => (
              <SourceCard key={src.url + idx} source={src} index={idx} language={language} />
            ))}
          </ol>
        </section>
      )}

      <section className="mt-6 px-5 sm:px-10 py-5 sm:py-6 rounded-b-2xl bg-sage-50 dark:bg-sage-850 border-t border-sage-200 dark:border-sage-750 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-md">
          <h3 className="font-semibold">{t.ansShareBoxTitle}</h3>
          <p className="text-sm text-sage-600 dark:text-sage-300 leading-relaxed">{t.ansShareBoxDesc}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {shareTargets.map(({ name, onClick, Icon, color }) => (
            <button
              key={name}
              onClick={onClick}
              title={name}
              aria-label={`${t.ansShare}: ${name}`}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white dark:bg-sage-800 border border-sage-200 dark:border-sage-700 hover:border-brand-500 dark:hover:border-brand-400 transition-colors"
            >
              <Icon className={`w-[18px] h-[18px] ${color}`} />
            </button>
          ))}
          {hasNativeShare && (
            <button
              onClick={handleNativeShare}
              title={t.ansDeviceShare}
              aria-label={t.ansDeviceShare}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white dark:bg-sage-800 border border-sage-200 dark:border-sage-700 hover:border-brand-500 dark:hover:border-brand-400 transition-colors"
            >
              <Share2 className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </section>
    </article>
  );
};
