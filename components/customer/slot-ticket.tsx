/**
 * The customer's slot, as a ticket: a 12px stripe on the left (held stripes while waiting for the
 * deposit, solid lock teal once booked), the slot in 20/700, the job and total, and a status line.
 */
export function SlotTicket({
  stripe,
  slot,
  job,
  status,
  statusTone,
}: {
  stripe: "held" | "lock";
  slot: string;
  job: string;
  status?: string;
  statusTone?: "amber" | "pine";
}) {
  return (
    <div className="flex overflow-hidden rounded-[14px] ring-1 ring-line ring-inset">
      <span aria-hidden className={`w-3 shrink-0 ${stripe === "held" ? "bg-held" : "bg-lock"}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-4 py-3.5">
        <span className="text-[20px] leading-tight font-bold">{slot}</span>
        <span className="text-base text-sub">{job}</span>
        {status && <span className={`mt-1 text-secondary font-bold ${statusTone === "pine" ? "text-pine" : "text-amber-ink"}`}>{status}</span>}
      </div>
    </div>
  );
}
