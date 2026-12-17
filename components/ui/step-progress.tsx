"use client";

import { ChevronLeft, X } from "lucide-react";
import { useT } from "@/components/i18n/provider";
import { RoundIconButton } from "./round-icon-button";

/**
 * Step header for the new-quote flow: a close (first step) or back button, four thin segments
 * (pine filled, line empty) and "2/4".
 */
export function StepProgress({
  step,
  total = 4,
  onBack,
  closeHref,
  onClose,
}: {
  step: number;
  total?: number;
  onBack?: () => void;
  /** First step: where the close button goes (or onClose). */
  closeHref?: string;
  onClose?: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-4">
      {step === 1 ? (
        <RoundIconButton label={t.common.close} icon={X} href={closeHref} onClick={onClose} />
      ) : (
        <RoundIconButton label={t.common.back} icon={ChevronLeft} onClick={onBack} />
      )}
      <div
        className="flex flex-1 gap-1.5"
        role="progressbar"
        aria-label={t.steps.label}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        aria-valuetext={t.steps.stepOf(step, total)}
      >
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i < step ? "bg-pine" : "bg-line"}`} />
        ))}
      </div>
      <span className="text-secondary text-sub" aria-hidden>
        {step}/{total}
      </span>
    </div>
  );
}
