import React from "react";
import { translations, Language } from "../data/translations";
import { useVisitorStats } from "../lib/visitorCounter";
import { useUserCity, useUserLocalTime } from "../lib/geoUtils";

interface VisitorCounterProps {
  language: Language;
}

/** Live visitors, all-time visitors, and the reader's own city and time, for the footer. */
export const VisitorCounter: React.FC<VisitorCounterProps> = ({ language }) => {
  const { formattedTotal, formattedLive, isLoading } = useVisitorStats(language);
  const { city } = useUserCity(language);
  const { formattedTime } = useUserLocalTime(language);
  const t = translations[language] || translations.bn;

  const defaultTotal =
    language === "bn" ? "১" : language === "ar" ? "١" : language === "ur" ? "۱" : "1";

  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
      <div>
        <dt className="text-brand-200">{t.visitorCountLive}</dt>
        <dd className="mt-0.5 flex items-center gap-2 text-base font-medium text-white tabular-nums">
          <span className="h-2 w-2 rounded-full bg-brand-300" />
          {formattedLive} {t.visitorCountSuffix}
        </dd>
      </div>
      <div title={t.visitorCountTitle}>
        <dt className="text-brand-200">{t.visitorLifetimeLabel}</dt>
        <dd className="mt-0.5 text-base font-medium text-white tabular-nums">
          {isLoading ? "…" : `${formattedTotal || defaultTotal} ${t.visitorCountSuffix}`}
        </dd>
      </div>
      <div>
        <dt className="text-brand-200">{city}</dt>
        <dd className="mt-0.5 text-base font-medium text-white tabular-nums">{formattedTime}</dd>
      </div>
    </dl>
  );
};
