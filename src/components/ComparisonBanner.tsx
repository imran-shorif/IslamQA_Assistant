import React from "react";
import { Check, Minus } from "lucide-react";
import { translations, Language } from "../data/translations";

interface ComparisonBannerProps {
  language: Language;
}

export const ComparisonBanner: React.FC<ComparisonBannerProps> = ({ language }) => {
  const t = translations[language] || translations.bn;

  return (
    <section>
      <h2 className="display text-2xl sm:text-3xl">{t.compTitle}</h2>
      <p className="mt-2 max-w-2xl text-base text-sage-600 dark:text-sage-300 leading-relaxed">
        {t.compDesc}
      </p>

      <div className="mt-6 grid md:grid-cols-[2fr_3fr] gap-x-6 gap-y-8 md:items-center">
        <div className="md:pe-4">
          <h3 className="font-semibold text-sage-600 dark:text-sage-300">{t.compTradTitle}</h3>
          <ul className="mt-3 space-y-3 text-[15px] leading-relaxed text-sage-600 dark:text-sage-300">
            {[t.compTrad1, t.compTrad2, t.compTrad3].map((text) => (
              <li key={text} className="flex gap-3">
                <Minus className="w-4 h-4 mt-1.5 shrink-0 text-sage-400" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl bg-brand-900 text-brand-50 p-5 sm:p-8">
          <h3 className="text-lg font-semibold text-brass-200">{t.compAiTitle}</h3>
          <ul className="mt-4 space-y-3.5 text-base sm:text-[17px] leading-relaxed">
            {[
              t.compAi1Pre + t.compAi1Bold + t.compAi1Post,
              t.compAi2Pre + t.compAi2Highlight + t.compAi2Post,
              t.compAi3,
            ].map((text) => (
              <li key={text} className="flex gap-3">
                <Check className="w-[18px] h-[18px] mt-1.5 shrink-0 text-brass-300" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
