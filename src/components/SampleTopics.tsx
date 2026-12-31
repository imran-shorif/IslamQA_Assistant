import React, { useState } from "react";
import { Search } from "lucide-react";
import { SAMPLE_QUESTIONS, CATEGORIES } from "../data/sampleQuestions";
import { translations, Language } from "../data/translations";

interface SampleTopicsProps {
  onSelectQuestion: (questionText: string) => void;
  isLoading: boolean;
  language: Language;
}

export const SampleTopics: React.FC<SampleTopicsProps> = ({
  onSelectQuestion,
  isLoading,
  language,
}) => {
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const t = translations[language] || translations.bn;

  const filteredQuestions =
    activeCategory === "all"
      ? SAMPLE_QUESTIONS
      : SAMPLE_QUESTIONS.filter((q) => {
          if (activeCategory === "salah") return q.category.includes("Salah");
          if (activeCategory === "sawm") return q.category.includes("Sawm");
          if (activeCategory === "finance") return q.category.includes("Transactions");
          if (activeCategory === "taharah") return q.category.includes("Taharah");
          if (activeCategory === "family") return q.category.includes("Marriage") || q.category.includes("Family");
          return true;
        });

  const getCategoryLabel = (cat: typeof CATEGORIES[0]) => {
    if (language === "ar") return cat.labelAr;
    if (language === "ur") return cat.labelUr;
    if (language === "en") return cat.labelEn;
    return cat.labelBn;
  };

  return (
    <section>
      <h2 className="display text-2xl sm:text-3xl">{t.topicsHeading}</h2>

      <div className="mt-4 flex gap-6 overflow-x-auto no-scrollbar border-b border-sage-300 dark:border-sage-750">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            aria-pressed={activeCategory === cat.id}
            className={`min-h-11 -mb-px border-b-2 text-[15px] whitespace-nowrap shrink-0 transition-colors ${
              activeCategory === cat.id
                ? "border-brass-500 dark:border-brass-400 font-semibold text-sage-900 dark:text-white"
                : "border-transparent text-sage-600 dark:text-sage-300 hover:text-brand-700 dark:hover:text-brand-200"
            }`}
          >
            {getCategoryLabel(cat)}
          </button>
        ))}
      </div>

      <ul className="grid sm:grid-cols-2 sm:gap-x-10">
        {filteredQuestions.map((item) => {
          const displayText =
            language === "ar"
              ? (item.questionAr || item.question)
              : language === "ur"
              ? (item.questionUr || item.question)
              : language === "en"
              ? item.question
              : (item.questionBn || item.question);

          return (
            <li key={item.id} className="border-b border-sage-200 dark:border-sage-800">
              <button
                disabled={isLoading}
                onClick={() => onSelectQuestion(displayText)}
                className="group w-full h-full flex items-start justify-between gap-4 py-4 text-start"
              >
                <span className="text-[17px] leading-relaxed group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
                  {displayText}
                </span>
                <Search className="w-4 h-4 mt-1.5 shrink-0 text-sage-400 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
