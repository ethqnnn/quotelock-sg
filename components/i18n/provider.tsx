"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { dict, LANG_TAG, type Dict, type Lang } from "@/lib/i18n";

interface I18n {
  lang: Lang;
  t: Dict;
  setLang: (lang: Lang) => void;
}

const Ctx = createContext<I18n>({ lang: "en", t: dict("en"), setLang: () => undefined });

/**
 * The language for everything inside: the app (from the profile), the demo (from this browser) or a
 * customer page (from the quote). `onChange` saves a switch, if it should be saved at all. The wrapper
 * sets the lang attribute, so screen readers and the Chinese/Tamil fonts pick the right glyphs.
 */
export function I18nProvider({ initial, onChange, children }: { initial: Lang; onChange?: (lang: Lang) => void; children: React.ReactNode }) {
  const [lang, setState] = useState<Lang>(initial);
  const setLang = useCallback(
    (l: Lang) => {
      setState(l);
      onChange?.(l);
    },
    [onChange],
  );
  const value = useMemo(() => ({ lang, t: dict(lang), setLang }), [lang, setLang]);
  return (
    <Ctx.Provider value={value}>
      <div lang={LANG_TAG[lang]} className="contents">
        {children}
      </div>
    </Ctx.Provider>
  );
}

export function useI18n(): I18n {
  return useContext(Ctx);
}

export function useT(): Dict {
  return useContext(Ctx).t;
}
