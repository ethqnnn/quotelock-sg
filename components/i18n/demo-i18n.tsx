"use client";

import { useEffect } from "react";
import { langFromPreferences, toLang, type Lang } from "@/lib/i18n";
import { I18nProvider, useI18n } from "./provider";

const KEY = "sl:lang";

function save(lang: Lang) {
  try {
    window.localStorage.setItem(KEY, lang);
  } catch {
    // Storage blocked: the switch still works for this visit.
  }
}

/** After hydration: the language picked before on this device, or the browser's. */
function FromBrowser() {
  const { lang, setLang } = useI18n();
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(KEY);
    } catch {
      stored = null;
    }
    const want = stored ? toLang(stored) : langFromPreferences(navigator.languages);
    if (want !== lang) setLang(want);
    // Once, on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/** The /try demo's language: kept in this browser only, since there is no account. */
export function DemoI18n({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider initial="en" onChange={save}>
      <FromBrowser />
      {children}
    </I18nProvider>
  );
}

/** Pages before sign-in (login, not-found, error): the same device-only language as the demo. */
export const DeviceI18n = DemoI18n;
