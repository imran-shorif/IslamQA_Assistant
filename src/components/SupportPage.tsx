import React, { useState } from "react";
import { Copy, Check } from "lucide-react";
import { translations, Language } from "../data/translations";
import { PageHeader } from "./PageHeader";

interface SupportPageProps {
  onBackToHome: () => void;
  language?: Language;
}

export const SupportPage: React.FC<SupportPageProps> = ({ onBackToHome, language = "bn" }) => {
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const t = translations[language] || translations.bn;

  const bkashNumber = "+880 1728-245120";
  const rawNumber = "+8801728245120";
  const reference = "search-fatwa";

  const handleCopyNumber = () => {
    navigator.clipboard.writeText(rawNumber);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 2500);
  };

  const handleCopyRef = () => {
    navigator.clipboard.writeText(reference);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2500);
  };

  return (
    <div className="space-y-12 sm:space-y-16">
      <PageHeader
        title={`${t.supportHeroTitle1} ${t.supportHeroTitleHighlight}`}
        description={t.supportHeroDesc}
        backLabel={t.aboutBackBtn}
        onBack={onBackToHome}
      />

      <section className="grid lg:grid-cols-2 rounded-2xl border border-sage-200 dark:border-sage-750 bg-white dark:bg-sage-900 overflow-hidden">
        <div className="p-6 sm:p-9">
          <h2 className="text-xl font-semibold">bKash (বিকাশ)</h2>
          <p className="text-[15px] text-sage-500 dark:text-sage-400">Send Money, Personal</p>

          <p className="mt-7 text-[15px] text-sage-600 dark:text-sage-300">{t.supportBkashNumberLabel}</p>
          <p dir="ltr" className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums rtl:text-right">
            {bkashNumber}
          </p>
          <button
            onClick={handleCopyNumber}
            className="mt-4 inline-flex items-center gap-2 h-12 px-6 rounded-xl bg-[#D1106A] hover:bg-[#b00d59] text-white font-semibold transition-colors"
          >
            {copiedNumber ? <Check className="w-[18px] h-[18px]" /> : <Copy className="w-[18px] h-[18px]" />}
            {copiedNumber ? t.supportNumberCopied : t.supportCopyNumberBtn}
          </button>

          <div className="mt-8 pt-5 border-t border-sage-200 dark:border-sage-800 flex items-end justify-between gap-3">
            <div>
              <p className="text-[15px] text-sage-600 dark:text-sage-300">{t.supportRefLabel}</p>
              <p className="text-lg font-semibold" dir="ltr">{reference}</p>
            </div>
            <button
              onClick={handleCopyRef}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-sage-300 dark:border-sage-700 hover:border-brand-500 dark:hover:border-brand-400 text-[15px] transition-colors"
            >
              {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedRef ? t.supportRefCopied : t.supportCopyRefBtn}
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-9 bg-sage-100 dark:bg-sage-850">
          <h2 className="text-xl font-semibold">{t.supportHowToTitle}</h2>
          <ol className="mt-4 list-decimal ps-6 space-y-3 text-[17px] leading-relaxed marker:font-semibold marker:text-brass-600 dark:marker:text-brass-400">
            <li>{t.supportStep1Pre}{t.supportStep1Bold}{t.supportStep1Post}</li>
            <li>{t.supportStep2}</li>
            <li>{t.supportStep3Pre}<span dir="ltr" className="font-semibold whitespace-nowrap">{bkashNumber}</span></li>
            <li>{t.supportStep4}</li>
            <li>{t.supportStep5Pre}<span dir="ltr" className="font-semibold">{reference}</span></li>
            <li>{t.supportStep6}</li>
          </ol>
        </div>
      </section>

      <section>
        <h2 className="display text-2xl sm:text-3xl">{t.supportWhyImportantTitle}</h2>
        <dl className="mt-4 divide-y divide-sage-200 dark:divide-sage-800">
          {[
            [t.supportBenefit1Title, t.supportBenefit1Desc],
            [t.supportBenefit2Title, t.supportBenefit2Desc],
            [t.supportBenefit3Title, t.supportBenefit3Desc],
          ].map(([title, desc]) => (
            <div key={title} className="py-5 grid md:grid-cols-[1fr_2fr] gap-x-10 gap-y-1.5">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="text-[17px] leading-relaxed text-sage-600 dark:text-sage-300">{desc}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-8 display text-xl max-w-2xl">{t.supportDuaQuote}</p>
      </section>
    </div>
  );
};
