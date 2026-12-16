import type { LucideIcon } from "lucide-react";
import Link from "next/link";

/** A 44px mist circle holding one icon: back, close, settings, more. Always has an accessible name. */
export function RoundIconButton({
  label,
  icon: Icon,
  href,
  onClick,
  size = 44,
  className = "",
}: {
  label: string;
  icon: LucideIcon;
  href?: string;
  onClick?: () => void;
  size?: 40 | 44;
  className?: string;
}) {
  const cls = `inline-flex shrink-0 items-center justify-center rounded-full bg-mist text-ink transition-colors hover:bg-tint ${
    size === 40 ? "size-10" : "size-11"
  } ${className}`;
  const icon = <Icon size={20} strokeWidth={2.2} aria-hidden />;
  if (href) {
    return (
      <Link href={href} className={cls} aria-label={label} onClick={onClick}>
        {icon}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  );
}
