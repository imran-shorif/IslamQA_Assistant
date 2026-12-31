import React from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { translations, Language } from "../data/translations";

export type ThemeMode = "system" | "light" | "dark";

interface ThemeToggleProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  language?: Language;
}

/** Three-way switch that sits on the pine header, so it is always drawn light-on-dark. */
export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onThemeChange,
  language = "bn",
}) => {
  const t = translations[language] || translations.bn;
  const options = [
    { id: "light" as const, label: t.themeLight, Icon: Sun },
    { id: "dark" as const, label: t.themeDark, Icon: Moon },
    { id: "system" as const, label: t.themeDevice, Icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label={t.themeMenuTitle}
      className="inline-flex items-center rounded-lg bg-white/8 p-0.5"
    >
      {options.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onThemeChange(id)}
          aria-pressed={theme === id}
          aria-label={label}
          title={label}
          className={`flex h-9 w-10 lg:h-8 lg:w-8 items-center justify-center rounded-md transition-colors ${
            theme === id
              ? "bg-white/18 text-brass-300"
              : "text-brand-200 hover:text-white"
          }`}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
};
