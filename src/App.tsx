import React, { useState, useEffect, useLayoutEffect } from "react";
import { Header } from "./components/Header";
import { ComparisonBanner } from "./components/ComparisonBanner";
import { QuestionInput } from "./components/QuestionInput";
import { AnswerCard } from "./components/AnswerCard";
import { SampleTopics } from "./components/SampleTopics";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { SupportPage } from "./components/SupportPage";
import { AboutPage } from "./components/AboutPage";
import { ReferencePage } from "./components/ReferencePage";
import { AuthModal } from "./components/AuthModal";
import { VisitorCounter } from "./components/VisitorCounter";
import { KhatamStar } from "./components/KhatamStar";
import {
  QnAResponse,
  ChatHistoryItem,
  MadhhabCategory,
} from "./types";
import { useTheme } from "./hooks/useTheme";
import { translations, Language } from "./data/translations";
import { useAuth } from "./context/AuthContext";
import { detectDefaultLanguage } from "./lib/defaultLanguage";
import {
  saveHistoryItemToFirestore,
  fetchUserHistoryFromFirestore,
  deleteHistoryItemFromFirestore,
  clearUserHistoryFromFirestore,
} from "./lib/firestoreHistory";
import { AlertCircle, ArrowUp, MessageSquarePlus } from "lucide-react";

const STORAGE_KEY = "islamqa_ai_history_v1";
const LANG_STORAGE_KEY = "islamqa_language_pref";

export default function App() {
  const { currentUser } = useAuth();
  const { theme, setTheme } = useTheme();

  const [currentView, setCurrentView] = useState<"home" | "support" | "about" | "reference">(() => {
    if (typeof window !== "undefined") {
      const hash = window.location.hash.toLowerCase();
      const path = window.location.pathname.toLowerCase();
      if (hash === "#about" || path === "/about") return "about";
      if (hash === "#support" || path === "/support") return "support";
      if (hash === "#reference" || path === "/reference") return "reference";
    }
    return "home";
  });
  const [question, setQuestion] = useState("");
  const [selectedSources, setSelectedSources] = useState<MadhhabCategory[]>(["all"]);

  // The language the visitor picked, or else the one for their country
  const [language, setLanguage] = useState<Language>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(LANG_STORAGE_KEY) as Language;
      if (saved === "bn" || saved === "en" || saved === "ar" || saved === "ur") {
        return saved;
      }
    }
    return detectDefaultLanguage();
  });

  // Keep document language and direction (RTL for Arabic and Urdu) in sync, before the first paint
  useLayoutEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
      document.documentElement.dir = language === "ar" || language === "ur" ? "rtl" : "ltr";
    }
  }, [language]);

  const resolvedLanguage: Language = language;

  const handleLanguageChange = (newLang: Language) => {
    setLanguage(newLang);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, newLang);
    } catch (e) {
      console.warn("Could not save language to localStorage:", e);
    }
  };

  const t = translations[language] || translations.bn;

  const [isLoading, setIsLoading] = useState(false);
  const [currentResponse, setCurrentResponse] = useState<QnAResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [history, setHistory] = useState<ChatHistoryItem[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Auth modal state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup" | "forgot">("login");

  // Sync hash/URL with currentView
  useEffect(() => {
    const handleLocationChange = () => {
      const hash = window.location.hash.toLowerCase();
      const path = window.location.pathname.toLowerCase();
      if (hash === "#about" || path === "/about") {
        setCurrentView("about");
      } else if (hash === "#support" || path === "/support") {
        setCurrentView("support");
      } else if (hash === "#reference" || path === "/reference") {
        setCurrentView("reference");
      } else {
        setCurrentView("home");
      }
    };

    window.addEventListener("popstate", handleLocationChange);
    window.addEventListener("hashchange", handleLocationChange);
    return () => {
      window.removeEventListener("popstate", handleLocationChange);
      window.removeEventListener("hashchange", handleLocationChange);
    };
  }, []);

  // Initial load history from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setHistory(JSON.parse(saved));
      }
    } catch (e) {
      console.warn("Could not load history from localStorage:", e);
    }
  }, []);

  // Sync history with Firestore when user logs in
  useEffect(() => {
    let isCancelled = false;
    async function syncFirestoreHistory() {
      if (!currentUser) return;
      try {
        const cloudItems = await fetchUserHistoryFromFirestore(currentUser.uid);
        if (isCancelled) return;

        if (cloudItems && cloudItems.length > 0) {
          setHistory((prev) => {
            const map = new Map<string, ChatHistoryItem>();
            cloudItems.forEach((ci) => map.set(ci.id, ci));
            prev.forEach((pi) => {
              if (!map.has(pi.id)) {
                map.set(pi.id, pi);
                // Also persist unsynced local search to cloud
                saveHistoryItemToFirestore(currentUser.uid, pi, resolvedLanguage).catch(() => {});
              }
            });
            const merged = Array.from(map.values())
              .sort((a, b) => b.timestamp - a.timestamp)
              .slice(0, 50);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        } else {
          // Cloud empty; back-populate from current local history
          history.forEach((h) => {
            saveHistoryItemToFirestore(currentUser.uid, h, resolvedLanguage).catch(() => {});
          });
        }
      } catch (err) {
        console.warn("Could not sync history with Firestore:", err);
      }
    }

    syncFirestoreHistory();
    return () => {
      isCancelled = true;
    };
  }, [currentUser]);

  // Escape closes whichever overlay is open
  useEffect(() => {
    if (!isHistoryOpen && !isAuthModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsHistoryOpen(false);
        setIsAuthModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isHistoryOpen, isAuthModalOpen]);

  // Listen to window scroll to show/hide FAB
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 300);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Save history to localStorage and Firestore
  const saveToHistory = (item: ChatHistoryItem) => {
    try {
      const updated = [item, ...history.filter((h) => h.question !== item.question)].slice(0, 30);
      setHistory(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      if (currentUser) {
        saveHistoryItemToFirestore(currentUser.uid, item, resolvedLanguage).catch((e) => {
          console.warn("Could not save history to Firestore:", e);
        });
      }
    } catch (e) {
      console.warn("Could not save to history:", e);
    }
  };

  const handleClearHistory = () => {
    const ids = history.map((h) => h.id);
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
      if (currentUser && ids.length > 0) {
        clearUserHistoryFromFirestore(currentUser.uid, ids).catch(() => {});
      }
    } catch (e) {
      console.warn("Could not clear history:", e);
    }
  };

  const handleDeleteItem = (id: string) => {
    const updated = history.filter((h) => h.id !== id);
    setHistory(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      if (currentUser) {
        deleteHistoryItemFromFirestore(currentUser.uid, id).catch(() => {});
      }
    } catch (e) {
      console.warn("Could not delete history item:", e);
    }
  };

  // Rotating loading status messages
  useEffect(() => {
    let interval: any;
    if (isLoading) {
      setLoadingStep(0);
      interval = setInterval(() => {
        setLoadingStep((prev) => (prev + 1) % 3);
      }, 2500);
    }
    return () => clearInterval(interval);
  }, [isLoading]);

  const handleAskQuestion = async (customQuestion?: string) => {
    const q = (customQuestion || question).trim();
    if (!q || isLoading) return;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: q,
          language: resolvedLanguage,
          sources: selectedSources,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        let defaultErr = "ফতোয়া প্রক্রিয়া করতে সমস্যা হয়েছে।";
        if (language === "en") defaultErr = "Failed to process query.";
        else if (language === "ar") defaultErr = "فشل في معالجة الاستفسار.";
        else if (language === "ur") defaultErr = "فتویٰ حاصل کرنے میں دشواری پیش آئی۔";
        throw new Error(data.error || defaultErr);
      }

      const responseObj: QnAResponse = {
        id: data.id || "ans-" + Date.now(),
        question: data.question || q,
        answer:
          data.answer ||
          (language === "en"
            ? "No answer found."
            : language === "ar"
            ? "لم يتم العثور على إجابة."
            : language === "ur"
            ? "کوئی جواب نہیں مل سکا۔"
            : "কোনো উত্তর পাওয়া যায়নি।"),
        sources: data.sources || [],
        timestamp: data.timestamp || Date.now(),
        model: data.model || "gemini-3.8-flash (Search Fatwa Engine)",
        selectedSources: data.selectedSources || selectedSources,
      };

      setCurrentResponse(responseObj);

      // Save to history
      saveToHistory({
        id: responseObj.id,
        question: responseObj.question,
        answer: responseObj.answer,
        sources: responseObj.sources,
        timestamp: responseObj.timestamp,
        selectedSources: responseObj.selectedSources,
      });

      // Scroll to answer smoothly
      setTimeout(() => {
        const el = document.getElementById(`answer-${responseObj.id}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    } catch (err: any) {
      console.error("Ask question error:", err);
      let defaultConnectionErr = "দুঃখিত, সংযোগে ত্রুটি দেখা দিয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
      if (language === "en") defaultConnectionErr = "Sorry, connection error occurred. Please try again later.";
      else if (language === "ar") defaultConnectionErr = "عذراً، حدث خطأ في الاتصال. يرجى المحاولة لاحقاً.";
      else if (language === "ur") defaultConnectionErr = "معذرت، رابطہ منقطع ہو گیا۔ کچھ دیر بعد دوبارہ کوشش کریں۔";

      setErrorMessage(err.message || defaultConnectionErr);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetHome = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setCurrentView("home");
    window.history.pushState(null, "", "/");
    setCurrentResponse(null);
    setQuestion("");
    setErrorMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateToSupport = () => {
    setCurrentView("support");
    window.history.pushState(null, "", "#support");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateToAbout = () => {
    setCurrentView("about");
    window.history.pushState(null, "", "#about");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateToReference = () => {
    setCurrentView("reference");
    window.history.pushState(null, "", "#reference");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSelectSample = (sampleQuestion: string) => {
    setQuestion(sampleQuestion);
    handleAskQuestion(sampleQuestion);
  };

  const handleNewQuestion = () => {
    setQuestion("");
    setCurrentResponse(null);
    setErrorMessage(null);
    const inputElement = document.getElementById("islamic-question-input");
    if (inputElement) {
      inputElement.focus();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToInput = () => {
    const inputElement = document.getElementById("islamic-question-input");
    if (inputElement) {
      inputElement.scrollIntoView({ behavior: "smooth", block: "center" });
      inputElement.focus();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Once there is something to read, the introduction steps aside for the answer
  const showIntro = !currentResponse && !isLoading;

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        language={language}
        onLanguageChange={handleLanguageChange}
        historyCount={history.length}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onHomeClick={handleResetHome}
        theme={theme}
        onThemeChange={setTheme}
        currentView={currentView}
        onSupportClick={handleNavigateToSupport}
        onAboutClick={handleNavigateToAbout}
        onReferenceClick={handleNavigateToReference}
        onOpenAuthModal={() => {
          setAuthModalMode("login");
          setIsAuthModalOpen(true);
        }}
      />

      {currentView !== "home" ? (
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
          {currentView === "about" ? (
            <AboutPage
              onBackToHome={handleResetHome}
              onNavigateToSupport={handleNavigateToSupport}
              language={resolvedLanguage}
            />
          ) : currentView === "support" ? (
            <SupportPage onBackToHome={handleResetHome} language={resolvedLanguage} />
          ) : (
            <ReferencePage onBackToHome={handleResetHome} language={resolvedLanguage} />
          )}
        </main>
      ) : (
        <main className="flex-1 w-full">
          <div className="relative bg-brand-950 text-white">
            <div className="khatam-field absolute inset-0" aria-hidden="true" />
            <div
              className={`relative max-w-5xl mx-auto px-4 sm:px-6 pb-32 sm:pb-36 ${
                showIntro ? "pt-8 sm:pt-16" : "pt-4"
              }`}
            >
              {showIntro && (
                <>
                  <h1 className="display text-[2rem] sm:text-5xl max-w-2xl">{t.heroHeading1}</h1>
                  <p className="mt-3 sm:mt-4 max-w-xl text-base sm:text-lg leading-relaxed text-brand-100">
                    {t.heroDescPre}
                    {t.heroDescBold}
                    {t.heroDescPost}
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="relative max-w-5xl mx-auto px-4 sm:px-6 -mt-24 sm:-mt-26 pb-16 sm:pb-24">
            <QuestionInput
              question={question}
              onChange={setQuestion}
              onSubmit={(e) => {
                if (e) e.preventDefault();
                handleAskQuestion();
              }}
              isLoading={isLoading}
              onClear={() => setQuestion("")}
              language={resolvedLanguage}
              selectedSources={selectedSources}
              onSourcesChange={setSelectedSources}
            />

            {isLoading && (
              <div role="status" className="mt-8 flex items-center gap-5 px-1 sm:px-6 py-6">
                <KhatamStar className="star-turn w-12 h-12 shrink-0 text-brass-500 dark:text-brass-400" />
                <div>
                  <p className="display text-xl sm:text-2xl">{t.loadingTitle}</p>
                  <p className="mt-1 text-base text-sage-600 dark:text-sage-300">
                    {t.loadingSteps[loadingStep]}
                  </p>
                </div>
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-6 p-5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-3.5"
              >
                <AlertCircle className="w-5 h-5 mt-1 shrink-0 text-red-700 dark:text-red-300" />
                <div>
                  <h2 className="font-semibold text-red-900 dark:text-red-100">{t.errorTitle}</h2>
                  <p className="mt-0.5 text-[15px] leading-relaxed text-red-800 dark:text-red-200">
                    {errorMessage}
                  </p>
                  <button
                    onClick={() => handleAskQuestion()}
                    className="mt-3 h-10 px-4 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[15px] font-medium transition-colors"
                  >
                    {t.errorRetry}
                  </button>
                </div>
              </div>
            )}

            {currentResponse && !isLoading && (
              <div className="mt-6 sm:mt-8">
                <AnswerCard data={currentResponse} language={resolvedLanguage} />
              </div>
            )}

            {showIntro && (
              <div className="mt-14 sm:mt-20 space-y-16 sm:space-y-24">
                <SampleTopics
                  onSelectQuestion={handleSelectSample}
                  isLoading={isLoading}
                  language={resolvedLanguage}
                />
                <ComparisonBanner language={resolvedLanguage} />
              </div>
            )}
          </div>
        </main>
      )}

      {/* Floating actions */}
      <div className="fixed bottom-5 end-4 sm:end-6 z-20 flex items-center gap-2">
        {currentResponse && !isLoading && currentView === "home" && showScrollTop && (
          <button
            onClick={scrollToInput}
            className="flex items-center gap-2 h-12 px-5 rounded-full bg-brand-600 hover:bg-brand-700 text-white text-[15px] font-medium shadow-lg transition-colors"
          >
            <MessageSquarePlus className="w-[18px] h-[18px]" />
            {t.floatingNewQuestion}
          </button>
        )}
        {showScrollTop && (
          <button
            onClick={scrollToTop}
            title={t.floatingScrollTop}
            aria-label={t.floatingScrollTop}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white dark:bg-sage-800 border border-sage-300 dark:border-sage-700 shadow-lg hover:border-brand-500 transition-colors"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
        )}
      </div>

      <footer className="mt-auto bg-brand-950 text-brand-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-24 sm:pb-12">
          <div className="flex flex-col md:flex-row justify-between gap-8">
            <div>
              <p className="flex items-center gap-2.5 text-lg font-semibold text-white">
                <img src="/official-logo.jpg" alt="" className="h-9 w-9 rounded-lg ring-1 ring-brass-400/50" />
                {t.appName} {t.appSubtitle}
              </p>
              <nav className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
                <button onClick={handleNavigateToReference} className="hover:text-white hover:underline underline-offset-4">
                  {t.referenceBtn}
                </button>
                <button onClick={handleNavigateToAbout} className="hover:text-white hover:underline underline-offset-4">
                  {t.aboutBtn}
                </button>
                <button onClick={handleNavigateToSupport} className="hover:text-white hover:underline underline-offset-4">
                  {t.supportBtn}
                </button>
              </nav>
            </div>
            <VisitorCounter language={resolvedLanguage} />
          </div>
          <p className="mt-8 pt-6 border-t border-white/12 max-w-none text-sm leading-relaxed text-brand-200">
            <span className="font-semibold text-brand-100">{t.aiDisclaimerTitle}</span> {t.aiDisclaimerText}
          </p>
        </div>
      </footer>

      {/* History Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        history={history}
        onSelectHistoryItem={(item) => {
          setCurrentResponse({
            id: item.id,
            question: item.question,
            answer: item.answer,
            sources: item.sources,
            timestamp: item.timestamp,
            model: "Search Fatwa Knowledge Engine",
          });
          setQuestion(item.question);
          setErrorMessage(null);
          setCurrentView("home");
          if (currentView !== "home") window.history.pushState(null, "", "/");
          window.scrollTo({ top: 0 });
        }}
        onClearHistory={handleClearHistory}
        onDeleteItem={handleDeleteItem}
        language={resolvedLanguage}
        onOpenAuthModal={() => {
          setAuthModalMode("login");
          setIsAuthModalOpen(true);
        }}
      />

      {/* Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        language={resolvedLanguage}
        initialMode={authModalMode}
      />
    </div>
  );
}
