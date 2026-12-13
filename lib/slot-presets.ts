import { SG_TZ } from "./time";

const dayFmt = new Intl.DateTimeFormat("en-SG", { timeZone: SG_TZ, weekday: "short", day: "numeric", month: "short" });
const weekdayFmt = new Intl.DateTimeFormat("en-US", { timeZone: SG_TZ, weekday: "short" });

export interface SlotPreset {
  label: string;
  value: string;
}

function addDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Quick slot presets. The chip says "Tomorrow 2-4 PM" but the saved text carries the real date,
 * so a quote read days later is still unambiguous.
 */
export function slotPresets(now: Date): SlotPreset[] {
  const tomorrow = addDays(now, 1);
  const t = dayFmt.format(tomorrow);
  const presets: SlotPreset[] = [
    { label: "Tomorrow 10 AM-12 PM", value: `Tomorrow (${t}), 10:00 AM - 12:00 PM` },
    { label: "Tomorrow 2-4 PM", value: `Tomorrow (${t}), 2:00 PM - 4:00 PM` },
    { label: "Tomorrow 4-6 PM", value: `Tomorrow (${t}), 4:00 PM - 6:00 PM` },
  ];
  // Next Saturday (at least 2 days away so it does not duplicate "tomorrow").
  for (let i = 2; i <= 8; i++) {
    const d = addDays(now, i);
    if (weekdayFmt.format(d) === "Sat") {
      presets.push({ label: "Sat 10 AM-12 PM", value: `${dayFmt.format(d)}, 10:00 AM - 12:00 PM` });
      break;
    }
  }
  return presets;
}
