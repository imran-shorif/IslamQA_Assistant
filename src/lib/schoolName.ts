import { MADHHAB_CHRONOLOGY } from "../types";
import type { Language } from "../data/translations";

type School = (typeof MADHHAB_CHRONOLOGY)[number];

/** School name in the interface language, without the bracketed gloss some names carry. */
export function schoolName(school: School, language: Language): string {
  const name = {
    bn: school.nameBn,
    en: school.nameEn,
    ar: school.nameAr,
    ur: school.nameUr,
  }[language];
  return name.replace(/\s*\([^)]*\)\s*$/, "");
}

export function schoolNamesById(ids: string[], language: Language): string {
  return ids
    .map((id) => {
      const school = MADHHAB_CHRONOLOGY.find((s) => s.id === id);
      return school ? schoolName(school, language) : id;
    })
    .join(language === "ar" || language === "ur" ? "، " : ", ");
}
