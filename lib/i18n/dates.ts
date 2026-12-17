/**
 * Dates and slot times in each language (DESIGN-SPEC section 6), from fixed tables rather than Intl,
 * so the words match the mockups on every phone and in Node:
 *   en "Thu 17 Dec, 9am – 12pm"   zh "12月17日（周四）9:00 – 12:00"
 *   ms "Khamis 17 Dis, 9:00 – 12:00"   ta "வியாழன் 17 டிச, 9:00 – 12:00"
 * Every input is a Singapore calendar date (YYYY-MM-DD) or an instant, which is read in Singapore time.
 */

import { sgDateString } from "../time";
import type { Lang } from "./langs";

// TODO: native review (zh, ms, ta tables)

type Week = readonly [string, string, string, string, string, string, string];
type Year = readonly [string, string, string, string, string, string, string, string, string, string, string, string];

const WEEKDAY_SHORT: Record<Lang, Week> = {
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"],
  ms: ["Ahd", "Isn", "Sel", "Rab", "Kha", "Jum", "Sab"],
  ta: ["ஞாயி", "திங்", "செவ்", "புத", "வியா", "வெள்", "சனி"],
};

const WEEKDAY_LONG: Record<Lang, Week> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  zh: ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"],
  ms: ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"],
  ta: ["ஞாயிறு", "திங்கள்", "செவ்வாய்", "புதன்", "வியாழன்", "வெள்ளி", "சனி"],
};

const MONTH_SHORT: Record<Lang, Year> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  zh: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  ms: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"],
  ta: ["ஜன", "பிப்", "மார்", "ஏப்", "மே", "ஜூன்", "ஜூலை", "ஆக", "செப்", "அக்", "நவ", "டிச"],
};

const MONTH_LONG: Record<Lang, Year> = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  zh: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  ms: ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"],
  ta: ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"],
};

export type WindowId = "am" | "pm" | "eve";

const WINDOW_NAME: Record<Lang, Record<WindowId, string>> = {
  en: { am: "Morning", pm: "Afternoon", eve: "Late afternoon" },
  zh: { am: "上午", pm: "下午", eve: "傍晚" },
  ms: { am: "Pagi", pm: "Tengah hari", eve: "Petang" },
  ta: { am: "காலை", pm: "மதியம்", eve: "மாலை" },
};

const RANGE_12H: Record<WindowId, string> = { am: "9am – 12pm", pm: "12pm – 3pm", eve: "3pm – 6pm" };
const RANGE_24H: Record<WindowId, string> = { am: "9:00 – 12:00", pm: "12:00 – 15:00", eve: "15:00 – 18:00" };
const SHORT_12H: Record<WindowId, string> = { am: "9–12", pm: "12–3", eve: "3–6" };
const SHORT_24H: Record<WindowId, string> = { am: "9–12", pm: "12–15", eve: "15–18" };

function parts(value: string | Date): { y: number; m: number; d: number; wd: number } {
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : sgDateString(new Date(value));
  const [y, m, d] = date.split("-").map(Number);
  return { y, m: m - 1, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** Board column heads: "Thu", "周四", "Kha", "வியா". */
export function weekdayShort(date: string, lang: Lang = "en"): string {
  return WEEKDAY_SHORT[lang][parts(date).wd];
}

/** "Thu 17 Dec", "12月17日（周四）", "Khamis 17 Dis", "வியாழன் 17 டிச". */
export function dayLabel(date: string, lang: Lang = "en"): string {
  const p = parts(date);
  if (lang === "zh") return `${p.m + 1}月${p.d}日（${WEEKDAY_SHORT.zh[p.wd]}）`;
  if (lang === "en") return `${WEEKDAY_SHORT.en[p.wd]} ${p.d} ${MONTH_SHORT.en[p.m]}`;
  return `${WEEKDAY_LONG[lang][p.wd]} ${p.d} ${MONTH_SHORT[lang][p.m]}`;
}

export function windowName(w: WindowId, lang: Lang = "en"): string {
  return WINDOW_NAME[lang][w];
}

/** English keeps "9am – 12pm"; the other three use 24-hour "9:00 – 12:00". */
export function windowRange(w: WindowId, lang: Lang = "en"): string {
  return lang === "en" ? RANGE_12H[w] : RANGE_24H[w];
}

/** Narrow board headers: "9–12". */
export function windowShort(w: WindowId, lang: Lang = "en"): string {
  return lang === "en" ? SHORT_12H[w] : SHORT_24H[w];
}

/** The full slot. Chinese has no comma between the day and the time. */
export function slotText(date: string, w: WindowId, lang: Lang = "en"): string {
  return lang === "zh" ? `${dayLabel(date, lang)}${windowRange(w, lang)}` : `${dayLabel(date, lang)}, ${windowRange(w, lang)}`;
}

/** "17 Dec 2026", "2026年12月17日", "17 Dis 2026", "17 டிச 2026". Empty for no date. */
export function fullDate(value: string | Date | null | undefined, lang: Lang = "en"): string {
  if (!value) return "";
  const p = parts(value);
  if (lang === "zh") return `${p.y}年${p.m + 1}月${p.d}日`;
  return `${p.d} ${MONTH_SHORT[lang][p.m]} ${p.y}`;
}

/** "Fri 11 Dec" style for lists of payments (no year). */
export function shortDate(value: string | Date, lang: Lang = "en"): string {
  const p = parts(value);
  if (lang === "zh") return `${p.m + 1}月${p.d}日（${WEEKDAY_SHORT.zh[p.wd]}）`;
  return `${WEEKDAY_SHORT[lang][p.wd]} ${p.d} ${MONTH_SHORT[lang][p.m]}`;
}

/** "December", "12月", "Disember", "டிசம்பர்". */
export function monthName(value: string | Date, lang: Lang = "en"): string {
  return MONTH_LONG[lang][parts(value).m];
}

/** "Oct", "10月": for "General service, Oct". */
export function monthShort(value: string | Date, lang: Lang = "en"): string {
  return MONTH_SHORT[lang][parts(value).m];
}

/** Desktop Home's date line: "Thursday 17 December", "12月17日 星期四", "Khamis, 17 Disember". */
export function longDateLine(value: string | Date, lang: Lang = "en"): string {
  const p = parts(value);
  if (lang === "zh") return `${p.m + 1}月${p.d}日 ${WEEKDAY_LONG.zh[p.wd]}`;
  if (lang === "en") return `${WEEKDAY_LONG.en[p.wd]} ${p.d} ${MONTH_LONG.en[p.m]}`;
  return `${WEEKDAY_LONG[lang][p.wd]}, ${p.d} ${MONTH_LONG[lang][p.m]}`;
}

/** A clock time in Singapore: "3:15pm" in English, "15:15" in the others. */
export function clockTime(value: string | Date, lang: Lang = "en"): string {
  const d = new Date(value);
  const sg = new Date(d.getTime() + 8 * 3600_000);
  const h = sg.getUTCHours();
  const m = String(sg.getUTCMinutes()).padStart(2, "0");
  if (lang !== "en") return `${h}:${m}`;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
}
