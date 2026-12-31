import React, { useRef, useEffect } from "react";
import { Search, Loader2, X, Shuffle, Check } from "lucide-react";
import { getRandomIslamicQuestion } from "../data/sampleQuestions";
import { translations, Language } from "../data/translations";
import { MADHHAB_CHRONOLOGY, MadhhabCategory } from "../types";
import { schoolName } from "../lib/schoolName";

interface QuestionInputProps {
  question: string;
  onChange: (value: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  isLoading: boolean;
  onClear: () => void;
  language: Language;
  selectedSources: MadhhabCategory[];
  onSourcesChange: (sources: MadhhabCategory[]) => void;
}

export const QuestionInput: React.FC<QuestionInputProps> = ({
  question,
  onChange,
  onSubmit,
  isLoading,
  onClear,
  language,
  selectedSources,
  onSourcesChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const t = translations[language] || translations.bn;

  // Auto-resize textarea based on input content
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 220)}px`;
    }
  }, [question]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter while an input method is composing a word must not send the question
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (question.trim() && !isLoading) {
        onSubmit();
      }
    }
  };

  const handleGenerateRandom = () => {
    onChange(getRandomIslamicQuestion(question, language));
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const toggleSource = (id: MadhhabCategory) => {
    if (id === "all") {
      onSourcesChange(["all"]);
      return;
    }

    let next: MadhhabCategory[] = selectedSources.filter((s) => s !== "all");
    if (next.includes(id)) {
      next = next.filter((s) => s !== id);
      if (next.length === 0) {
        next = ["all"];
      }
    } else {
      next.push(id);
    }
    onSourcesChange(next);
  };

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl bg-white dark:bg-sage-900 border border-sage-200 dark:border-sage-750 shadow-[0_18px_40px_-18px_rgba(10,39,33,0.35)] focus-within:border-brand-500 dark:focus-within:border-brand-400 transition-colors"
    >
      <div className="relative">
        <textarea
          ref={textareaRef}
          id="islamic-question-input"
          value={question}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t.inputPlaceholder}
          aria-label={t.inputPlaceholder}
          rows={2}
          disabled={isLoading}
          className="block w-full bg-transparent resize-none outline-none text-lg sm:text-xl leading-relaxed placeholder:text-sage-500 dark:placeholder:text-sage-400 ps-4 sm:ps-6 pe-12 pt-4 sm:pt-5 pb-3 min-h-[92px]"
        />
        {question.length > 0 && !isLoading && (
          <button
            type="button"
            onClick={() => {
              onClear();
              textareaRef.current?.focus();
            }}
            title={t.inputClear}
            aria-label={t.inputClear}
            className="absolute top-3 end-3 flex h-9 w-9 items-center justify-center rounded-full text-sage-500 dark:text-sage-400 hover:bg-sage-100 dark:hover:bg-sage-800 transition-colors"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        )}
      </div>

      <fieldset className="px-4 sm:px-6 pt-3.5 pb-4 border-t border-sage-200 dark:border-sage-800">
        <legend className="sr-only">{t.sourcePrompt}</legend>
        <p className="mb-2.5 text-[15px]">
          <span className="font-medium">{t.sourcePrompt}</span>{" "}
          <span className="text-sm text-sage-500 dark:text-sage-400">{t.sourcePromptHelp}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {MADHHAB_CHRONOLOGY.map((school) => {
            const isSelected = selectedSources.includes(school.id);
            return (
              <button
                type="button"
                key={school.id}
                onClick={() => toggleSource(school.id)}
                aria-pressed={isSelected}
                className={`inline-flex items-center gap-1.5 min-h-10 sm:min-h-9 px-3.5 rounded-full text-[15px] border transition-colors ${
                  isSelected
                    ? "bg-brand-600 border-brand-600 text-white font-medium"
                    : "border-sage-300 dark:border-sage-700 text-sage-700 dark:text-sage-200 hover:border-brand-500 hover:text-brand-700 dark:hover:border-brand-400 dark:hover:text-brand-200"
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                {schoolName(school, language)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="px-4 sm:px-6 pb-4 sm:pb-5 flex flex-wrap items-center sm:justify-end gap-2.5 sm:gap-3">
        <button
          type="button"
          id="random-question-btn"
          onClick={handleGenerateRandom}
          disabled={isLoading}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 h-12 px-2.5 sm:px-6 rounded-xl border-2 border-brand-600 dark:border-brand-400 text-[15px] sm:text-base font-semibold whitespace-nowrap text-brand-700 dark:text-brand-200 hover:bg-brand-50 dark:hover:bg-brand-900 disabled:opacity-50 transition-colors"
        >
          <Shuffle className="w-4 h-4 shrink-0" />
          {t.inputRandom}
        </button>

        <button
          type="submit"
          id="submit-question-btn"
          disabled={!question.trim() || isLoading}
          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 sm:gap-2 h-12 px-2.5 sm:px-7 whitespace-nowrap rounded-xl bg-brand-600 hover:bg-brand-700 dark:hover:bg-brand-500 text-white text-[15px] sm:text-base font-semibold transition-colors disabled:bg-sage-200 disabled:text-sage-500 dark:disabled:bg-sage-800 dark:disabled:text-sage-400 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <Loader2 className="w-[18px] h-[18px] animate-spin" />
          ) : (
            <Search className="w-[18px] h-[18px]" />
          )}
          {isLoading ? t.inputSearching : t.inputSubmit}
        </button>
      </div>
    </form>
  );
};
