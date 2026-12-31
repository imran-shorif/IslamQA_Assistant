import React from "react";
import { X, Trash2, Cloud } from "lucide-react";
import { ChatHistoryItem } from "../types";
import { translations, Language } from "../data/translations";
import { useAuth } from "../context/AuthContext";
import { KhatamStar } from "./KhatamStar";

const CLOSE_LABEL: Record<Language, string> = {
  bn: "বন্ধ করুন",
  en: "Close",
  ar: "إغلاق",
  ur: "بند کریں",
};

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  history: ChatHistoryItem[];
  onSelectHistoryItem: (item: ChatHistoryItem) => void;
  onClearHistory: () => void;
  onDeleteItem: (id: string) => void;
  language: Language;
  onOpenAuthModal?: () => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  history,
  onSelectHistoryItem,
  onClearHistory,
  onDeleteItem,
  language,
  onOpenAuthModal,
}) => {
  const { currentUser } = useAuth();
  if (!isOpen) return null;
  const t = translations[language] || translations.bn;

  const syncLabel =
    language === "bn"
      ? "ক্লাউড সিঙ্ক চালু (ফায়ারবেস)"
      : language === "ar"
      ? "مزامنة سحابية نشطة (Firebase)"
      : language === "ur"
      ? "کلاؤڈ ہم آہنگی فعال ہے (Firebase)"
      : "Cloud Synced (Firebase)";

  const guestLabel =
    language === "bn"
      ? "গেস্ট মোড (লোকাল স্টোরেজ)"
      : language === "ar"
      ? "وضع الزائر (تخزين محلي)"
      : language === "ur"
      ? "مہمان موڈ (مقامی اسٹوریج)"
      : "Guest Mode (Local Storage)";

  return (
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label={t.historyDrawerTitle}>
      <div className="absolute inset-0 bg-brand-950/70" onClick={onClose} aria-hidden="true" />

      <div className="absolute inset-y-0 end-0 w-full max-w-md bg-white dark:bg-sage-900 shadow-2xl flex flex-col">
        <div className="ps-5 pe-3 h-16 shrink-0 bg-brand-950 text-white flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.historyDrawerTitle}</h2>
          <button
            autoFocus
            onClick={onClose}
            aria-label={CLOSE_LABEL[language]}
            title={CLOSE_LABEL[language]}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-brand-100 hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-sage-200 dark:border-sage-800 text-sm flex items-center justify-between gap-3">
          {currentUser ? (
            <span className="flex items-center gap-2 text-brand-600 dark:text-brand-300">
              <Cloud className="w-4 h-4" />
              {syncLabel}
            </span>
          ) : (
            <>
              <span className="text-sage-500 dark:text-sage-400">{guestLabel}</span>
              {onOpenAuthModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuthModal();
                  }}
                  className="font-semibold text-brand-600 dark:text-brand-300 hover:underline underline-offset-4"
                >
                  {t.authSignIn}
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5">
          {history.length === 0 ? (
            <div className="py-16 text-center">
              <KhatamStar className="w-12 h-12 mx-auto text-brass-400" />
              <p className="mt-5 text-lg font-medium">{t.historyEmptyTitle}</p>
              <p className="mt-1 text-[15px] text-sage-500 dark:text-sage-400">{t.historyEmptyDesc}</p>
            </div>
          ) : (
            <ul className="divide-y divide-sage-200 dark:divide-sage-800">
              {history.map((item) => (
                <li key={item.id} className="flex items-start gap-1">
                  <button
                    onClick={() => {
                      onSelectHistoryItem(item);
                      onClose();
                    }}
                    className="group flex-1 min-w-0 py-4 text-start"
                  >
                    <span dir="auto" className="line-clamp-2 text-base font-medium leading-snug group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
                      {item.question}
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-x-4 text-sm text-sage-500 dark:text-sage-400">
                      <span>
                        {new Date(item.timestamp).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                      {item.sources && item.sources.length > 0 && (
                        <span>{t.historyReferencesCount(item.sources.length)}</span>
                      )}
                    </span>
                  </button>
                  <button
                    onClick={() => onDeleteItem(item.id)}
                    title={t.historyDelete}
                    aria-label={`${t.historyDelete}: ${item.question}`}
                    className="mt-2.5 -me-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sage-500 dark:text-sage-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-sage-100 dark:hover:bg-sage-800 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {history.length > 0 && (
          <div className="p-4 border-t border-sage-200 dark:border-sage-800">
            <button
              onClick={onClearHistory}
              className="w-full flex items-center justify-center gap-2 h-11 rounded-lg text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 text-[15px] font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              {t.historyClearAll}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
