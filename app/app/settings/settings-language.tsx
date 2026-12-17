"use client";

import { Globe } from "lucide-react";
import { LanguageSwitch } from "@/components/i18n/language-picker";
import { useT } from "@/components/i18n/provider";

/** Settings: the app language, as a row of four. Saved to the profile by the app's provider. */
export function SettingsLanguage() {
  const t = useT();
  return (
    <section className="mb-7 flex flex-col gap-3" aria-labelledby="lang-title">
      <h2 id="lang-title" className="flex items-center gap-2 text-section font-bold">
        <Globe size={18} aria-hidden /> {t.lang.title}
      </h2>
      <LanguageSwitch layout="row" />
      <p className="text-secondary text-sub">{t.settings.languageNote}</p>
    </section>
  );
}
