import { Check } from "lucide-react";

/**
 * The 24px radio mark. Visual only: put it inside an element with role="radio" and aria-checked
 * (see ListRow), so the whole row is the tap target.
 */
export function RadioMark({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-6 shrink-0 items-center justify-center rounded-full ${checked ? "bg-pine" : "border-2 border-radio-off bg-surface"}`}
    >
      {checked && <Check size={13} strokeWidth={3.6} className="text-white" />}
    </span>
  );
}
