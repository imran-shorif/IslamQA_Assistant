import React from "react";
import { ExternalLink } from "lucide-react";
import { translations, Language } from "../data/translations";
import { MADHHAB_CHRONOLOGY, BrainPortal } from "../types";
import { schoolName } from "../lib/schoolName";
import { PageHeader } from "./PageHeader";

interface ReferencePageProps {
  onBackToHome: () => void;
  language?: Language;
}

export const ReferencePage: React.FC<ReferencePageProps> = ({
  onBackToHome,
  language = "bn",
}) => {
  const t = translations[language] || translations.bn;

  const getSummaryNote = (item: (typeof MADHHAB_CHRONOLOGY)[number]) => {
    switch (language) {
      case "en":
        return item.summaryNoteEn;
      case "ar":
        return item.summaryNoteAr;
      case "ur":
        return item.summaryNoteUr;
      default:
        return item.summaryNoteBn;
    }
  };

  const getPortalDesc = (portal: BrainPortal) => {
    switch (language) {
      case "en":
        return portal.descriptionEn;
      case "ar":
        return portal.descriptionAr;
      case "ur":
        return portal.descriptionUr;
      default:
        return portal.descriptionBn;
    }
  };

  const title =
    language === "en"
    ? "Search Fatwa Knowledge Brain & Verified Portals"
    : language === "ar"
    ? "شبكة مراجع وقواعد بيانات سيرش فتاوى المعتمدة"
    : language === "ur"
    ? "سرچ فتاویٰ کے مستند علمی مراجع و مصادر"
    : "Search Fatwa রেফারেন্স ও সোর্স ব্রেন";
  const description =
    language === "en"
    ? "Search Fatwa is a generalized Islamic inquiry platform. When you ask a question, our AI brain routes your question to the authoritative, verified fatwa portals of the selected madhhab or category, citing every reference with direct live hyperlinks."
    : language === "ar"
    ? "سيرش فتاوى منصة فقهية شاملة غير منحازة لمصدر واحد. عند طرح أي سؤال، يوجه المحرك الذكي بحثه إلى المواقع وقواعد البيانات المعتمدة للمذهب المختار مع توثيق كافة الفتاوى بروابط مباشرة حية."
    : language === "ur"
    ? "سرچ فتاویٰ ایک جامع و غیر جانبدار علمی سرچ انجن ہے۔ جب آپ کوئی سوال پوچھتے ہیں تو منتخب کردہ مکتبہ فکر کے معتبر و مستند پورٹلز سے جواب ترتیب دے کر لائیو لنکس کے ساتھ حوالہ دیا جاتا ہے۔"
    : "সার্চ ফতোয়া একটি সার্বজনীন ফতোয়া ও জ্ঞান অনুসন্ধান প্ল্যাটফর্ম। প্রশ্ন করার সময় আপনি যে মাযহাব বা উৎস নির্বাচন করবেন, আমাদের এআই ব্রেন সেই মাযহাবের জন্য নির্ধারিত বিশ্বস্ত পোর্টালসমূহ থেকে উত্তর সংগ্রহ করে এবং প্রতিটি তথ্যের সাথে সক্রিয় হাইপারলিঙ্কযুক্ত রেফারেন্স প্রদান করে।";
  const linkingTitle =
    language === "en"
    ? "Transparent Brain Routing & Direct Hyperlinking"
    : language === "ar"
    ? "توجيه ذكي ومباشر وتوثيق بروابط حية"
    : language === "ur"
    ? "شفاف حوالہ جات اور براہِ راست لائیو لنکس"
    : "স্বচ্ছ উৎস নির্বাচন ও সরাসরি রেফারেন্স হাইপারলিঙ্ক";
  const linkingText =
    language === "en"
    ? "Every response from Search Fatwa cites the exact source institution or portal it was synthesized from. You can click on any cited reference or source card to view the original Arabic/Bengali/English text on the official institutions' portals."
    : language === "ar"
    ? "تتضمن كل إجابة توثيقاً صريحاً للمؤسسة الفقهية أو الموقع المعتمد الذي تم استقاء الفتوى منه، مع إمكانية النقر على أي رابط لمطالعة الفتوى الأصلية في موقعها الرسمي."
    : language === "ur"
    ? "سرچ فتاویٰ کے ہر جواب کے ساتھ متعلقہ ادارے یا پورٹل کا نام اور براہِ راست کلک ایبل لنک دیا جاتا ہے تاکہ آپ اصل ماخذ پر جا کر مطالعہ کر سکیں۔"
    : "সার্চ ফতোয়া থেকে প্রদত্ত প্রতিটি উত্তরের নিচে সুনির্দিষ্ট রেফারেন্স ও সক্রিয় হাইপারলিঙ্ক থাকে, যা নির্দেশ করে কোন প্রতিষ্ঠান বা ওয়েবসাইট থেকে উত্তরটি নেওয়া হয়েছে। লিঙ্কে ক্লিক করে সরাসরি সংশ্লিষ্ট অফিসিয়াল পোর্টালে গিয়ে বিস্তারিত ফতোয়া ও মূল দলিল পাঠ করা যায়।";
  const suggestTitle =
    language === "en"
    ? "Know of another authentic online fatwa institution?"
    : language === "ar"
    ? "هل تقترح إضافة موقع أو مؤسسة فقهية رسمية أخرى؟"
    : language === "ur"
    ? "کیا آپ کے پاس کسی اور معتبر فتاویٰ ادارے یا پورٹل کی تجویز ہے؟"
    : "অন্য কোনো স্বীকৃত ফতোয়া প্রতিষ্ঠান বা ওয়েবসাইট সংযুক্ত করার প্রস্তাব আছে?";
  const suggestText =
    language === "en"
    ? "Search Fatwa is continuously expanding its multi-school brain network to represent established, traditional Islamic scholarship across all mainstream madhhabs."
    : language === "ar"
    ? "تعمل منصة سيرش فتاوى باستمرار على توسيع شبكة المراجع لتمثيل الفقه الإسلامي الأصيل عبر مختلف المذاهب المعترف بها."
    : language === "ur"
    ? "سرچ فتاویٰ تمام معتبر فقہی مکاتب فکر کے مصدقہ اور باضابطہ علمی اداروں کو شامل کر کے ہر مسلمان کے لیے آسان رسائی فراہم کرتا ہے۔"
    : "সার্চ ফতোয়া প্রতিনিয়ত বিভিন্ন স্বীকৃত মাযহাব ও ঘরানার প্রামাণ্য অনলাইন ফতোয়া ডাটাবেজ সমন্বিত করে সার্বজনীন রেফারেন্স সেবা প্রদান করছে।";

  // "All sources" only repeats every portal below, so the page lists the schools themselves
  const schools = MADHHAB_CHRONOLOGY.filter((school) => school.id !== "all");

  return (
    <div className="space-y-12 sm:space-y-16">
      <PageHeader title={title} description={description} backLabel={t.aboutBackBtn} onBack={onBackToHome} />

      <section className="rounded-2xl bg-brand-900 text-brand-50 p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-brass-200">{linkingTitle}</h2>
        <p className="mt-2 max-w-3xl text-[17px] leading-relaxed">{linkingText}</p>
      </section>

      <div>
        <nav className="flex flex-wrap gap-2 pb-10">
          {schools.map((school) => (
            <button
              key={school.id}
              onClick={() => document.getElementById(`school-${school.id}`)?.scrollIntoView({ behavior: "smooth" })}
              className="min-h-10 px-4 rounded-full border border-sage-300 dark:border-sage-700 text-[15px] hover:border-brand-500 hover:text-brand-700 dark:hover:border-brand-400 dark:hover:text-brand-200 transition-colors"
            >
              {schoolName(school, language)}
            </button>
          ))}
        </nav>

        {schools.map((school) => (
          <section
            key={school.id}
            id={`school-${school.id}`}
            className="scroll-mt-16 py-8 sm:py-10 border-t border-sage-300 dark:border-sage-750 grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-x-10 gap-y-4"
          >
            <div>
              <h2 className="display text-2xl sm:text-3xl">{schoolName(school, language)}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-sage-600 dark:text-sage-300">
                {getSummaryNote(school)}
              </p>
            </div>
            <ul className="min-w-0 divide-y divide-sage-200 dark:divide-sage-800">
              {school.portals.map((portal) => (
                <li key={portal.url + portal.title}>
                  <a
                    href={portal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-start justify-between gap-4 py-4"
                  >
                    <span className="min-w-0">
                      <span className="block text-[17px] font-semibold group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors">
                        {portal.title}
                      </span>
                      <span className="block mt-0.5 text-[15px] leading-relaxed text-sage-600 dark:text-sage-300">
                        {getPortalDesc(portal)}
                      </span>
                      <span dir="ltr" className="block mt-1 text-sm text-brand-600 dark:text-brand-300 truncate rtl:text-right">
                        {portal.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                      </span>
                    </span>
                    <ExternalLink className="w-4 h-4 mt-1.5 shrink-0 text-sage-400 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="pt-10 border-t border-sage-300 dark:border-sage-750">
          <h2 className="text-lg font-semibold">{suggestTitle}</h2>
          <p className="mt-1.5 max-w-3xl text-[17px] leading-relaxed text-sage-600 dark:text-sage-300">{suggestText}</p>
          <button
            onClick={onBackToHome}
            className="mt-6 h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold transition-colors"
          >
            {t.aboutBackToQnaBtn}
          </button>
        </section>
      </div>
    </div>
  );
};
