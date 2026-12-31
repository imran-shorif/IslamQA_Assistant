import React from "react";
import { ArrowLeft } from "lucide-react";

interface PageHeaderProps {
  title: string;
  description: string;
  backLabel: string;
  onBack: () => void;
}

/** Shared opening of the inner pages: way back, title, one paragraph. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, description, backLabel, onBack }) => (
  <header>
    <button
      onClick={onBack}
      className="inline-flex items-center gap-2 text-[15px] font-medium text-brand-600 dark:text-brand-300 hover:underline underline-offset-4"
    >
      <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
      {backLabel}
    </button>
    <h1 className="display mt-6 text-[2rem] sm:text-5xl max-w-3xl">{title}</h1>
    <p className="mt-4 max-w-2xl text-lg leading-relaxed text-sage-600 dark:text-sage-300">{description}</p>
  </header>
);
