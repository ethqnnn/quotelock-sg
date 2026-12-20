/**
 * The landing page's sample week and hero demo (Phase 5 Part 2). Pure, so the page, the share image
 * and the tests all draw the same thing. Every word a contractor would also see in the app comes
 * from the app's own code: the WhatsApp message (quoteMessage), the job line (jobText), slot names
 * and times (lib/i18n/dates), money (formatMoney) and the pay line (dict().wa.payLine).
 */
import { dict, serviceName } from "./i18n";
import { slotText, weekdayShort, windowName, windowRange } from "./i18n/dates";
import type { Lang } from "./i18n/langs";
import { formatMoney } from "./money";
import { jobText } from "./presets";
import type { SlotWindow } from "./slots";
import { quoteMessage } from "./whatsapp";

/** Mrs Tan's job: 2 × Chemical wash at S$80, a 30% deposit, Friday afternoon. */
export const DEMO = {
  customer: "Mrs Tan",
  company: "Apex Aircon",
  service: "Chemical wash",
  units: 2,
  totalCents: 16000,
  depositCents: 4800,
  date: "2026-12-18",
  window: "pm" as SlotWindow,
  link: "slotlocksg.com/q/7KX2",
} as const;

export type HeroStep = 0 | 1 | 2;
export type CellState = "locked" | "held" | "claim" | "open";
export interface Cell {
  name: string;
  state: CellState;
}

/** The WhatsApp message the app would send for the demo job, with the link split off. */
export function heroMessage(lang: Lang): { text: string; link: string } {
  const lines = quoteMessage(
    {
      customerName: DEMO.customer,
      companyName: DEMO.company,
      // The price list hands jobText the service name already in the quote's language, as here.
      job: jobText(serviceName(DEMO.service, lang), DEMO.units, lang),
      slot: slotText(DEMO.date, DEMO.window, lang),
      totalCents: DEMO.totalCents,
      depositCents: DEMO.depositCents,
      link: DEMO.link,
    },
    lang,
  ).split("\n");
  return { text: lines.slice(0, -1).join("\n"), link: lines[lines.length - 1] };
}

/** "Pay the S$48 deposit to lock your slot." in each language, as a sentence. */
export function payLine(lang: Lang): string {
  return dict(lang).wa.payLine(formatMoney(DEMO.depositCents)).replace(/[:：]\s*$/, lang === "zh" ? "。" : ".");
}

const MINI_DAYS = ["2026-12-17", "2026-12-18", "2026-12-19"];
const BIG_DAYS = ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-21"];
const WINDOWS: SlotWindow[] = ["am", "pm", "eve"];

/** The other bookings on the big board. */
const BOOKINGS: { date: string; window: SlotWindow; name: string; state: CellState }[] = [
  { date: "2026-12-16", window: "am", name: "Mr Lim", state: "locked" },
  { date: "2026-12-16", window: "eve", name: "Mr Koh", state: "locked" },
  { date: "2026-12-17", window: "pm", name: "Ravi", state: "locked" },
  { date: "2026-12-18", window: "pm", name: "Mrs Tan", state: "held" },
  { date: "2026-12-19", window: "am", name: "Mdm Lee", state: "locked" },
  { date: "2026-12-21", window: "am", name: "Mr Rajan", state: "held" },
];

const dayHead = (date: string, lang: Lang) => ({ day: weekdayShort(date, lang), num: String(Number(date.slice(8))) });

/** Mrs Tan's cell in the hero, by step: held, says paid, locked. */
export function tanCell(step: HeroStep, lang: Lang): Cell {
  const l = dict(lang).landing;
  return step === 0 ? { name: l.cHeld, state: "held" } : step === 1 ? { name: l.cClaim, state: "claim" } : { name: l.cLocked, state: "locked" };
}

/** The hero's small board: three days, morning and afternoon. */
export function miniBoard(lang: Lang, step: HeroStep) {
  return {
    days: MINI_DAYS.map((d) => dayHead(d, lang)),
    rows: [
      { range: windowRange("am", lang), cells: [{ name: "Mr Lim", state: "locked" }, { name: "", state: "open" }, { name: "Mdm Lee", state: "locked" }] as Cell[] },
      { range: windowRange("pm", lang), cells: [{ name: "Ravi", state: "locked" }, tanCell(step, lang), { name: "", state: "open" }] as Cell[] },
    ],
  };
}

/** The "How a quote works" board: five days, three windows. */
export function bigBoard(lang: Lang) {
  return {
    days: BIG_DAYS.map((d) => dayHead(d, lang)),
    rows: WINDOWS.map((w) => ({
      name: windowName(w, lang),
      range: windowRange(w, lang),
      cells: BIG_DAYS.map((date): Cell => {
        const b = BOOKINGS.find((x) => x.date === date && x.window === w);
        return b ? { name: b.name, state: b.state } : { name: "", state: "open" };
      }),
    })),
  };
}
