/**
 * TEMPORARY: three candidate app marks for /brand-preview. Once the owner picks one, it moves to
 * components/brand/mark.tsx and this file and /brand-preview are deleted.
 *
 * All drawn on a 64x64 grid with token colours. `small` drops detail that turns to mush at 16px.
 */
import { color } from "@/lib/tokens";

export interface MarkProps {
  size: number;
  small?: boolean;
  title?: string;
}

function Svg({ size, title, children }: { size: number; title?: string; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

/** A. Chat bubble holding a booked time slot with a tick: "quote on WhatsApp, slot confirmed". */
export function MarkBubble({ size, small, title }: MarkProps) {
  return (
    <Svg size={size} title={title}>
      <rect width="64" height="64" rx="15" fill={color.ink} />
      <path
        d="M19 12h26c5.5 0 10 4.5 10 10v12c0 5.5-4.5 10-10 10H27l-9.5 8.2c-.9.8-2.3.1-2.2-1.1L16 43.6C12 42.4 9 38.6 9 34V22c0-5.5 4.5-10 10-10Z"
        fill={color.accent}
      />
      {small ? (
        <path d="M22 28.5l6.5 6.5L42 21.5" fill="none" stroke={color.ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <>
          <rect x="17" y="20" width="30" height="16" rx="5" fill={color.paper} />
          <path d="M25.5 28l4 4 9-8.5" fill="none" stroke={color.ink} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

/** B. An "S" built from two stacked slot bars: the top bar teal (the deposit), the bottom bar paper (the job). */
export function MarkStackedS({ size, small, title }: MarkProps) {
  const w = small ? 11 : 10;
  return (
    <Svg size={size} title={title}>
      <rect width="64" height="64" rx="15" fill={color.ink} />
      <path d="M47 17H25.5a8.5 8.5 0 0 0 0 17H32" fill="none" stroke={color.accent} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 34h6.5a8.5 8.5 0 0 1 0 17H17" fill="none" stroke={color.paper} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** C. A day of time slots with one booked and ticked: "your slot is locked". */
export function MarkSlots({ size, small, title }: MarkProps) {
  return (
    <Svg size={size} title={title}>
      <rect width="64" height="64" rx="15" fill={color.accent} />
      {small ? (
        <>
          <rect x="13" y="10" width="38" height="9" rx="4.5" fill={color.ink} opacity="0.28" />
          <rect x="9" y="23" width="46" height="18" rx="7" fill={color.ink} />
          <path d="M24 32l5 5 11-10" fill="none" stroke={color.accent} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="13" y="45" width="38" height="9" rx="4.5" fill={color.ink} opacity="0.28" />
        </>
      ) : (
        <>
          <rect x="14" y="11" width="36" height="8" rx="4" fill={color.ink} opacity="0.25" />
          <rect x="10" y="23" width="44" height="18" rx="7" fill={color.ink} />
          <path d="M24.5 32l4.5 4.5 10.5-10" fill="none" stroke={color.accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="14" y="45" width="36" height="8" rx="4" fill={color.ink} opacity="0.25" />
        </>
      )}
    </Svg>
  );
}

export const MARK_OPTIONS = [
  { id: "A", name: "Slot bubble", blurb: "A WhatsApp-style chat bubble holding a booked slot with a tick.", Mark: MarkBubble },
  { id: "B", name: "Stacked S", blurb: "An S made from two stacked slot bars: teal deposit on top, the job below.", Mark: MarkStackedS },
  { id: "C", name: "Booked slot", blurb: "A day of time slots with the middle one booked and ticked.", Mark: MarkSlots },
] as const;
