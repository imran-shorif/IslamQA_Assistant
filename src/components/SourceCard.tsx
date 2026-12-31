import React, { useState } from "react";
import { ExternalLink, Copy, Check } from "lucide-react";
import { IslamQASource } from "../types";
import { translations, Language } from "../data/translations";

interface SourceCardProps {
  source: IslamQASource;
  index: number;
  language?: Language;
}

/** One cited fatwa: the whole row opens the original page, the side button copies its link. */
export const SourceCard: React.FC<SourceCardProps> = ({ source, index, language = "bn" }) => {
  const [copied, setCopied] = useState(false);
  const t = translations[language] || translations.bn;
  const domain = source.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(source.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  return (
    <li className="flex items-start gap-1 border-b border-sage-200 dark:border-sage-800 last:border-b-0">
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        title={source.url}
        className="group flex-1 min-w-0 flex gap-4 py-4 rounded-lg"
      >
        <span className="w-8 h-8 shrink-0 rounded-full border border-brass-500 dark:border-brass-400 text-brass-700 dark:text-brass-300 text-[15px] font-semibold flex items-center justify-center tabular-nums">
          {index + 1}
        </span>
        <span className="min-w-0">
          <span dir="auto" className="block text-[17px] font-medium leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
            {source.title || (source.questionNo ? `Fatwa #${source.questionNo}` : domain)}
          </span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sage-500 dark:text-sage-400">
            <span dir="ltr">{domain}</span>
            {source.questionNo && (
              <span>
                {t.ansFatwaNoPrefix}
                {source.questionNo}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 font-medium text-brand-600 dark:text-brand-300 group-hover:underline underline-offset-4">
              {t.ansReadOriginal}
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </span>
        </span>
      </a>
      <button
        type="button"
        onClick={handleCopyLink}
        title={copied ? t.ansCopySuccess : t.ansCopyBtn}
        aria-label={copied ? t.ansCopySuccess : t.ansCopyBtn}
        className="mt-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sage-500 dark:text-sage-400 hover:bg-sage-100 dark:hover:bg-sage-800 transition-colors"
      >
        {copied ? <Check className="w-4 h-4 text-brand-600 dark:text-brand-300" /> : <Copy className="w-4 h-4" />}
      </button>
    </li>
  );
};
