import React, { useState, useRef, useEffect } from "react";
import {
  History,
  Globe,
  LogOut,
  ChevronDown,
  Cloud,
  Menu,
  X,
} from "lucide-react";
import { ThemeToggle, ThemeMode } from "./ThemeToggle";
import { translations, Language } from "../data/translations";
import { useAuth } from "../context/AuthContext";

type View = "home" | "support" | "about" | "reference";

interface HeaderProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  historyCount: number;
  onOpenHistory: () => void;
  onHomeClick: (e: React.MouseEvent) => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  currentView: View;
  onSupportClick: () => void;
  onAboutClick: () => void;
  onReferenceClick: () => void;
  onOpenAuthModal: () => void;
}

const LANGUAGES: { id: Language; label: string }[] = [
  { id: "bn", label: "বাংলা" },
  { id: "en", label: "English" },
  { id: "ar", label: "العربية" },
  { id: "ur", label: "اردو" },
];

const MENU_LABEL: Record<Language, string> = {
  bn: "মেনু",
  en: "Menu",
  ar: "القائمة",
  ur: "مینو",
};

const SYNC_LABEL: Record<Language, string> = {
  bn: "ক্লাউড সিঙ্ক সক্রিয়",
  en: "Cloud sync active",
  ar: "المزامنة السحابية مفعّلة",
  ur: "کلاؤڈ ہم آہنگی فعال ہے",
};

export const Header: React.FC<HeaderProps> = ({
  language,
  onLanguageChange,
  historyCount,
  onOpenHistory,
  onHomeClick,
  theme,
  onThemeChange,
  currentView,
  onSupportClick,
  onAboutClick,
  onReferenceClick,
  onOpenAuthModal,
}) => {
  const { currentUser, logout } = useAuth();
  const t = translations[language] || translations.bn;
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close menus on an outside click or Escape
  useEffect(() => {
    if (!isUserMenuOpen && !isMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!userMenuRef.current?.contains(target)) setIsUserMenuOpen(false);
      if (!headerRef.current?.contains(target)) setIsMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
        setIsMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isUserMenuOpen, isMenuOpen]);

  const navItems: { view: View; label: string; onClick: () => void }[] = [
    { view: "reference", label: t.referenceBtn, onClick: onReferenceClick },
    { view: "about", label: t.aboutBtn, onClick: onAboutClick },
    { view: "support", label: t.supportBtn, onClick: onSupportClick },
  ];

  return (
    <header ref={headerRef} className="sticky top-0 z-30 bg-brand-950 text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-2 lg:gap-3">
        <a
          href="/"
          onClick={(e) => {
            setIsMenuOpen(false);
            onHomeClick(e);
          }}
          title={t.homeTitle}
          className="flex items-center gap-2 sm:gap-2.5 rounded-lg min-w-0"
        >
          <img
            src="/official-logo.jpg"
            alt=""
            className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-brass-400/50"
          />
          <span className="text-base sm:text-lg font-semibold truncate">
            {t.appName} {t.appSubtitle}
          </span>
        </a>

        <nav className="hidden lg:flex items-center gap-1 ms-6">
          {navItems.map((item) => (
            <button
              key={item.view}
              onClick={item.onClick}
              aria-current={currentView === item.view ? "page" : undefined}
              className={`h-9 px-3 rounded-lg text-[15px] transition-colors ${
                currentView === item.view
                  ? "text-brass-300 font-medium"
                  : "text-brand-100 hover:text-white hover:bg-white/8"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="ms-auto shrink-0 flex items-center sm:gap-2">
          <button
            id="history-toggle-btn"
            onClick={onOpenHistory}
            title={t.historyTitle}
            aria-label={t.historyTitle}
            className="relative flex items-center gap-1.5 h-10 lg:h-9 px-2.5 rounded-lg text-[15px] text-brand-100 hover:text-white hover:bg-white/8 transition-colors"
          >
            <History className="w-[18px] h-[18px]" />
            <span className="hidden lg:inline">{t.historyBtn}</span>
            {historyCount > 0 && (
              <span className="max-lg:absolute max-lg:top-0 max-lg:end-0 min-w-4 lg:min-w-5 h-4 lg:h-5 px-1 rounded-full bg-brand-700 lg:bg-white/15 text-[11px] lg:text-xs font-medium flex items-center justify-center tabular-nums">
                {historyCount}
              </span>
            )}
          </button>

          <label className="relative flex items-center h-10 lg:h-9 ps-2 rounded-lg text-brand-100 hover:text-white hover:bg-white/8 transition-colors">
            <Globe className="w-[18px] h-[18px] shrink-0" />
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as Language)}
              aria-label="Language"
              className="appearance-none bg-transparent h-full ps-1.5 pe-2 sm:pe-6 text-[15px] rounded-lg"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id} className="bg-brand-950 text-white">
                  {lang.label}
                </option>
              ))}
            </select>
            <ChevronDown className="hidden sm:block w-3.5 h-3.5 absolute end-1.5 pointer-events-none" />
          </label>

          <div className="hidden lg:block">
            <ThemeToggle theme={theme} onThemeChange={onThemeChange} language={language} />
          </div>

          {currentUser ? (
            <div className="relative shrink-0" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                aria-expanded={isUserMenuOpen}
                title={currentUser.displayName || currentUser.email || t.authAccount}
                className="flex items-center gap-1 h-10 px-1 rounded-lg hover:bg-white/8 transition-colors"
              >
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt=""
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-brass-400/60"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-brand-600 ring-1 ring-brass-400/60 font-semibold text-sm flex items-center justify-center">
                    {(currentUser.displayName || currentUser.email || "U").charAt(0).toUpperCase()}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-brand-200" />
              </button>

              {isUserMenuOpen && (
                <div className="absolute end-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl bg-white dark:bg-sage-900 text-sage-900 dark:text-sage-100 border border-sage-200 dark:border-sage-750 shadow-xl p-1.5 z-50">
                  <div className="px-3 py-2">
                    <p className="text-sm font-semibold truncate">{currentUser.displayName || "User"}</p>
                    <p className="text-sm text-sage-500 dark:text-sage-400 truncate">{currentUser.email}</p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-brand-600 dark:text-brand-300">
                      <Cloud className="w-3.5 h-3.5" />
                      {SYNC_LABEL[language]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setIsUserMenuOpen(false);
                      await logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-sm rounded-lg text-red-700 dark:text-red-300 hover:bg-sage-100 dark:hover:bg-sage-800 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    {t.authSignOut}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              title={t.authSignInOrRegister}
              className="hidden sm:block h-9 px-4 rounded-lg border border-brass-400/60 text-brass-200 hover:bg-brass-400/15 text-[15px] font-medium transition-colors whitespace-nowrap"
            >
              {t.authSignIn}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-expanded={isMenuOpen}
            aria-label={MENU_LABEL[language]}
            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg text-brand-100 hover:bg-white/8 transition-colors"
          >
            {isMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {isMenuOpen && (
        <div className="lg:hidden absolute inset-x-0 top-full bg-brand-950 border-t border-white/10 shadow-xl px-4 sm:px-6 pb-5 pt-2">
          <nav className="flex flex-col">
            {navItems.map((item) => (
              <button
                key={item.view}
                onClick={() => {
                  setIsMenuOpen(false);
                  item.onClick();
                }}
                aria-current={currentView === item.view ? "page" : undefined}
                className={`text-start py-3 text-lg border-b border-white/10 ${
                  currentView === item.view ? "text-brass-300" : "text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-4 flex items-center justify-between gap-3">
            <ThemeToggle theme={theme} onThemeChange={onThemeChange} language={language} />
            {!currentUser && (
              <button
                type="button"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenAuthModal();
                }}
                className="sm:hidden h-10 px-5 rounded-lg border border-brass-400/60 text-brass-200 font-medium"
              >
                {t.authSignIn}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
