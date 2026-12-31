import React from "react";
import { Check, Minus } from "lucide-react";
import { translations, Language } from "../data/translations";
import { PageHeader } from "./PageHeader";

interface AboutPageProps {
  onBackToHome: () => void;
  onNavigateToSupport: () => void;
  language?: Language;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  onBackToHome,
  onNavigateToSupport,
  language = "bn",
}) => {
  const t = translations[language] || translations.bn;
  const heading = "display text-2xl sm:text-3xl";
  const body = "text-[17px] leading-relaxed text-sage-600 dark:text-sage-300";

  return (
    <div className="space-y-16 sm:space-y-20">
      <PageHeader
        title={`${t.aboutHeroTitle1} ${t.aboutHeroTitleHighlight}`}
        description={t.aboutHeroDesc}
        backLabel={t.aboutBackBtn}
        onBack={onBackToHome}
      />

      <section className="rounded-2xl bg-brand-900 text-brand-50 p-6 sm:p-10">
        <h2 className="text-lg font-semibold text-brass-200">{t.aboutQuoteTitle}</h2>
        <div className="mt-4 space-y-5 max-w-3xl text-[17px] sm:text-lg leading-[1.8]">
          <p>{t.aboutQuoteP1}</p>
          <p>{t.aboutQuoteP2}</p>
        </div>
      </section>

      <section>
        <h2 className={heading}>{t.aboutProblemHeading}</h2>
        <div className="mt-6 grid md:grid-cols-2 gap-x-12 gap-y-8">
          {[
            [t.aboutProb1Title, t.aboutProb1Desc],
            [t.aboutProb2Title, t.aboutProb2Desc],
          ].map(([title, desc]) => (
            <div key={title}>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className={`mt-1.5 ${body}`}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className={heading}>{t.aboutSolutionHeading}</h2>
        <dl className="mt-4 divide-y divide-sage-200 dark:divide-sage-800">
          {[
            [t.aboutSol1Title, t.aboutSol1Desc],
            [t.aboutSol2Title, t.aboutSol2Desc],
            [t.aboutSol3Title, t.aboutSol3Desc],
          ].map(([title, desc]) => (
            <div key={title} className="py-5 grid md:grid-cols-[1fr_2fr] gap-x-10 gap-y-1.5">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className={`${body} break-words min-w-0`}>{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className={`${heading} max-w-3xl`}>{t.aboutWhyDiffHeading}</h2>
        <div className="mt-6 grid md:grid-cols-2 gap-x-12 gap-y-8">
          <div>
            <h3 className="text-lg font-semibold">{t.aboutWhyTradTitle}</h3>
            <ul className={`mt-3 space-y-3 ${body}`}>
              {[t.aboutWhyTrad1, t.aboutWhyTrad2, t.aboutWhyTrad3].map((text) => (
                <li key={text} className="flex gap-3">
                  <Minus className="w-4 h-4 mt-2 shrink-0 text-sage-400" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-brand-700 dark:text-brand-200">{t.aboutWhySmartTitle}</h3>
            <ul className="mt-3 space-y-3 text-[17px] leading-relaxed">
              {[t.aboutWhySmart1, t.aboutWhySmart2, t.aboutWhySmart3].map((text) => (
                <li key={text} className="flex gap-3">
                  <Check className="w-[18px] h-[18px] mt-1.5 shrink-0 text-brass-500 dark:text-brass-400" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="border-t border-sage-300 dark:border-sage-750 pt-8">
        <h2 className="text-lg font-semibold">{t.aboutDisclaimerTitle}</h2>
        <p className={`mt-1.5 max-w-3xl ${body}`}>{t.aboutDisclaimerDesc}</p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <button
            onClick={onBackToHome}
            className="h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors"
          >
            {t.aboutBackToQnaBtn}
          </button>
          <button
            onClick={onNavigateToSupport}
            className="h-12 px-6 rounded-xl border border-sage-300 dark:border-sage-700 hover:border-brand-500 dark:hover:border-brand-400 font-medium transition-colors"
          >
            {t.aboutSupportBkashBtn}
          </button>
        </div>
      </section>
    </div>
  );
};
