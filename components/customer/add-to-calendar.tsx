"use client";

import { CalendarPlus } from "lucide-react";
import { useT } from "@/components/i18n/provider";
import { buttonClass } from "@/components/ui/button";
import { buildIcs, googleCalendarLink, type CalendarEvent } from "@/lib/calendar";

/**
 * "Add to calendar" on the booked screen. The .ics file opens the phone's own calendar (iPhone, most
 * Android phones); Google Calendar is the second choice. On the real page the file comes from
 * /q/[id]/calendar; the demo has no server, so it builds the file here.
 */
export function AddToCalendar({ event, icsHref }: { event: CalendarEvent; icsHref?: string }) {
  const c = useT().customer;
  // The page's own link goes in the event; read on tap so the server and browser render the same HTML.
  const here = () => ({ ...event, url: event.url || window.location.href.split("#")[0] });
  function downloadHere(e: React.MouseEvent) {
    if (icsHref) return;
    e.preventDefault();
    const url = URL.createObjectURL(new Blob([buildIcs(here())], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "booking.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return (
    <div className="flex flex-col gap-1">
      <a href={icsHref ?? "#"} onClick={downloadHere} className={buttonClass("tonal", "w-full")} data-testid="add-calendar">
        <CalendarPlus size={20} aria-hidden /> {c.addCalendar}
      </a>
      <a
        href={googleCalendarLink(event)}
        onClick={(e) => {
          e.currentTarget.href = googleCalendarLink(here());
        }}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center justify-center text-secondary font-bold text-pine underline-offset-2 hover:underline"
      >
        {c.googleCalendar}
      </a>
    </div>
  );
}

/** The booked screen's check: pops in and draws itself; still for "reduce motion". */
export function LockedMark() {
  return (
    <span className="lock-pop flex size-12 items-center justify-center rounded-full bg-lock text-lock-ink" aria-hidden>
      <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path className="lock-draw" d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}
