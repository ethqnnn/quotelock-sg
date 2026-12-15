import { CircleCheck, Clock, Hourglass, Lock, TriangleAlert, Wallet, X } from "lucide-react";
import type { Age } from "@/lib/pipeline";
import type { QuoteStatus } from "@/lib/types";

const TONE = {
  neutral: "bg-ink/5 text-ink-soft",
  wait: "bg-wait-soft text-wait",
  overdue: "bg-overdue-soft text-overdue",
  locked: "bg-accent-soft text-ink",
  ok: "bg-ok-soft text-ok",
} as const;

/** Status as the contractor thinks about it. Colours come from the tokens and pass AA. */
export function statusChip(status: QuoteStatus, age: Age): { label: string; tone: keyof typeof TONE; icon: typeof Clock } {
  switch (status) {
    case "pending":
      if (age === "red") return { label: "No reply 2 days", tone: "overdue", icon: TriangleAlert };
      if (age === "amber") return { label: "No reply 1 day", tone: "wait", icon: Hourglass };
      return { label: "Sent", tone: "neutral", icon: Clock };
    case "deposit_claimed":
      return { label: "Check payment", tone: "wait", icon: Wallet };
    case "slot_locked":
      return { label: "Slot locked", tone: "locked", icon: Lock };
    case "unpaid_balance":
      return { label: "Balance due", tone: "overdue", icon: Wallet };
    case "completed":
      return { label: "Paid", tone: "ok", icon: CircleCheck };
    case "cancelled":
      return { label: "Cancelled", tone: "neutral", icon: X };
  }
}

export function StatusChip({ status, age = "fresh" }: { status: QuoteStatus; age?: Age }) {
  const c = statusChip(status, age);
  const Icon = c.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONE[c.tone]}`}>
      <Icon size={13} strokeWidth={2.5} aria-hidden />
      {c.label}
    </span>
  );
}
