/**
 * Dictionaries (DESIGN-SPEC section 6). `dict(lang)` for server code and plain functions; client
 * components use `useT()` from components/i18n/provider.
 */

import { en, type Dict } from "./en";
import type { Lang } from "./langs";
import { ms } from "./ms";
import { ta } from "./ta";
import { zh } from "./zh";

export type { Dict } from "./en";
export * from "./langs";

const DICTS: Record<Lang, Dict> = { en, zh, ms, ta };

export function dict(lang: Lang = "en"): Dict {
  return DICTS[lang] ?? en;
}

/** A message the server wrote in English, in the reader's language when we have it. */
export function serverText(t: Dict, message: string | null | undefined): string {
  if (!message) return "";
  return t.server[message] ?? message;
}

/** Every value of a field-errors object, translated. */
export function serverErrors<E extends Record<string, string>>(t: Dict, errors: E): E {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(errors)) out[k] = serverText(t, v);
  return out as E;
}

/** A default price-list name ("Chemical wash") in another language; the contractor's own names stay as typed. */
export function serviceName(name: string, lang: Lang = "en"): string {
  if (lang === "en") return name;
  const key = Object.keys(en.services).find((k) => k.toLowerCase() === name.trim().toLowerCase());
  return key ? (DICTS[lang].services[key] ?? name) : name;
}
