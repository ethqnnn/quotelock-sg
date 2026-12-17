"use client";

import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";
import type { Lang } from "@/lib/i18n";
import { I18nProvider } from "./provider";

/**
 * The signed-in app's language: from the profile, saved back on every switch. Client screens change
 * at once; the refresh brings the server-rendered pages (Settings, Upgrade) along.
 */
export function AppI18n({ initial, save, children }: { initial: Lang; save: (lang: string) => Promise<{ ok: boolean }>; children: React.ReactNode }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const onChange = useCallback(
    (lang: Lang) => {
      startTransition(async () => {
        const res = await save(lang).catch(() => ({ ok: false }));
        if (res.ok) router.refresh();
      });
    },
    [save, router],
  );
  return (
    <I18nProvider initial={initial} onChange={onChange}>
      {children}
    </I18nProvider>
  );
}
