"use client";

import { Check, Globe } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { LANG_NAME, LANG_SHORT, LANG_TAG, LANGS, type Lang } from "@/lib/i18n";
import { useI18n } from "./provider";

/** Phone header: a globe chip ("EN") that opens the language sheet. */
export function LanguageChip() {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-mist px-3 text-secondary font-bold text-ink hover:bg-tint"
        aria-label={t.lang.chip(LANG_NAME[lang])}
      >
        <Globe size={18} aria-hidden /> <span lang={LANG_TAG[lang]}>{LANG_SHORT[lang]}</span>
      </button>
      {open && <LanguageSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Each language named in itself, one row each, then Done. */
export function LanguageSheet({ onClose }: { onClose: () => void }) {
  const { lang, setLang, t } = useI18n();
  return (
    <Sheet title={t.lang.title} onClose={onClose}>
      <p className="-mt-2 text-base text-sub">{t.lang.note}</p>
      <div role="radiogroup" aria-label={t.lang.title} className="flex flex-col">
        {LANGS.map((l, i) => {
          const on = l === lang;
          return (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={on}
              lang={LANG_TAG[l]}
              onClick={() => setLang(l)}
              className={`flex min-h-14 items-center justify-between gap-3 px-1 text-left text-body ${i > 0 ? "border-t border-line" : ""} ${on ? "font-bold text-pine" : "font-medium"}`}
            >
              {LANG_NAME[l]}
              {on && <Check size={22} strokeWidth={2.6} aria-hidden />}
            </button>
          );
        })}
      </div>
      <button type="button" className={buttonClass("primary", "w-full")} onClick={onClose}>
        {t.common.done}
      </button>
    </Sheet>
  );
}

/**
 * Segmented language switch: 2×2 in the desktop sidebar, one row of four on the customer page and in
 * Settings. Uses the provider's language unless `value`/`onChange` are given.
 */
export function LanguageSwitch({
  layout = "grid",
  value,
  onChange,
  label,
  size = "md",
  className = "",
}: {
  layout?: "grid" | "row";
  /** "sm": the customer page's small switch. */
  size?: "md" | "sm";
  value?: Lang;
  onChange?: (l: Lang) => void;
  label?: string;
  className?: string;
}) {
  const i18n = useI18n();
  const current = value ?? i18n.lang;
  const pick = onChange ?? i18n.setLang;
  return (
    <div
      role="radiogroup"
      aria-label={label ?? i18n.t.lang.title}
      className={`grid gap-1 rounded-[12px] bg-mist p-1 ${layout === "grid" ? "grid-cols-2" : "grid-cols-4"} ${size === "sm" ? "w-[248px] max-w-full" : ""} ${className}`}
    >
      {LANGS.map((l) => {
        const on = l === current;
        return (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={LANG_NAME[l]}
            lang={LANG_TAG[l]}
            onClick={() => pick(l)}
            className={`${size === "sm" ? "min-h-10 text-small" : "min-h-10 text-secondary"} rounded-[9px] px-2 font-bold transition-colors ${on ? "bg-surface text-ink shadow-[0_1px_2px_rgba(23,35,33,0.14),0_0_0_1px_rgba(23,35,33,0.04)]" : "text-sub hover:text-ink"}`}
          >
            {LANG_SHORT[l]}
          </button>
        );
      })}
    </div>
  );
}
