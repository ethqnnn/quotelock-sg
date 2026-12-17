/**
 * The four languages (DESIGN-SPEC section 6). Kept free of the dictionaries so server code, the
 * database layer and tests can import it cheaply.
 */

export const LANGS = ["en", "zh", "ms", "ta"] as const;
export type Lang = (typeof LANGS)[number];

/** Names as each language writes itself, for the language sheet. */
export const LANG_NAME: Record<Lang, string> = { en: "English", zh: "中文", ms: "Bahasa Melayu", ta: "தமிழ்" };

/** Short labels for the switches: EN, 中文, BM, தமிழ். */
export const LANG_SHORT: Record<Lang, string> = { en: "EN", zh: "中文", ms: "BM", ta: "தமிழ்" };

/** BCP 47 tags for the lang attribute. */
export const LANG_TAG: Record<Lang, string> = { en: "en-SG", zh: "zh-Hans-SG", ms: "ms-SG", ta: "ta-SG" };

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export function toLang(v: unknown, fallback: Lang = "en"): Lang {
  return isLang(v) ? v : fallback;
}

/**
 * The best of our four languages for an Accept-Language header or navigator.languages, e.g.
 * "zh-CN,zh;q=0.9,en;q=0.8" -> "zh". English when nothing matches. "id" (Indonesian) is not Malay.
 */
export function langFromPreferences(prefs: string | readonly string[] | null | undefined): Lang {
  if (!prefs) return "en";
  const list =
    typeof prefs === "string"
      ? prefs
          .split(",")
          .map((part) => {
            const [tag, ...params] = part.trim().split(";");
            const q = params.map((p) => /^q=([\d.]+)$/.exec(p.trim())).find(Boolean);
            return { tag: tag.toLowerCase(), q: q ? Number(q[1]) : 1 };
          })
          .filter((x) => x.tag && x.q > 0)
          .sort((a, b) => b.q - a.q)
          .map((x) => x.tag)
      : prefs.map((t) => t.toLowerCase());
  for (const tag of list) {
    const base = tag.split("-")[0];
    if (base === "en") return "en";
    if (base === "zh") return "zh";
    if (base === "ms") return "ms";
    if (base === "ta") return "ta";
  }
  return "en";
}
