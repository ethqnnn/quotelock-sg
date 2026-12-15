import { Lock } from "lucide-react";
import Link from "next/link";

type LogoSize = "sm" | "md" | "lg";

const SIZES: Record<LogoSize, { mark: number; text: string; gap: string }> = {
  sm: { mark: 24, text: "text-[17px]", gap: "gap-1.5" },
  md: { mark: 32, text: "text-xl", gap: "gap-2" },
  lg: { mark: 48, text: "text-3xl", gap: "gap-3" },
};

/** Placeholder until the owner picks the new mark (Phase 1). Replaced by components/brand/mark.tsx. */
function PlaceholderMark({ size }: { size: number }) {
  return (
    <span className="grid place-items-center rounded-md bg-ink text-accent" style={{ width: size, height: size }}>
      <Lock size={Math.round(size / 2)} aria-hidden />
    </span>
  );
}

/**
 * The SlotLock SG lockup: mark + "SlotLock" wordmark with a quiet "SG".
 * `href={null}` renders it without a link. `tone="dark"` is for dark backgrounds.
 */
export function Logo({
  href = "/",
  size = "md",
  tone = "light",
  mark,
}: {
  href?: string | null;
  size?: LogoSize;
  tone?: "light" | "dark";
  /** Render a different mark (used by /brand-preview to compare options). */
  mark?: (size: number) => React.ReactNode;
}) {
  const s = SIZES[size];
  const content = (
    <span className={`inline-flex items-center ${s.gap}`}>
      {mark ? mark(s.mark) : <PlaceholderMark size={s.mark} />}
      <span className={`font-display font-extrabold tracking-tight ${s.text} ${tone === "dark" ? "text-paper" : "text-ink"}`}>
        SlotLock
        <span className={`ml-1 align-[0.1em] text-[0.62em] font-semibold tracking-wide ${tone === "dark" ? "text-paper/60" : "text-ink-soft"}`}>
          SG
        </span>
      </span>
    </span>
  );
  if (href === null) return content;
  return (
    <Link href={href} className="inline-flex min-h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-strong" aria-label="SlotLock SG home">
      {content}
    </Link>
  );
}
