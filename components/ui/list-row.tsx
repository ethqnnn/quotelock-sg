import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { RadioMark } from "./radio";

const ROW = "flex w-full items-center gap-3.5 border-b border-line py-2 text-left text-ink transition-colors";

/**
 * A full-width row on white with a hairline below: 60 to 66px tall. Optional radio on the left and a
 * chevron or a value on the right. As a link (`href`), a button (`onClick`), or a radio (`radio`).
 */
export function ListRow({
  title,
  sub,
  right,
  chevron = false,
  href,
  onClick,
  radio,
  tall = false,
  className = "",
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  chevron?: boolean;
  href?: string;
  onClick?: () => void;
  /** Makes the row a radio: whole row toggles, with the 24px mark on the left. */
  radio?: { checked: boolean };
  tall?: boolean;
  className?: string;
}) {
  const body = (
    <>
      {radio && <RadioMark checked={radio.checked} />}
      <span className="min-w-0 flex-1">
        <span className="block text-body font-bold">{title}</span>
        {sub && <span className="block text-secondary text-sub">{sub}</span>}
      </span>
      {right !== undefined && <span className="shrink-0 text-base text-sub">{right}</span>}
      {chevron && <ChevronRight size={20} className="shrink-0 text-sub" aria-hidden />}
    </>
  );
  const cls = `${ROW} ${tall ? "min-h-[66px]" : "min-h-15"} ${onClick || href ? "hover:bg-mist/60" : ""} ${className}`;
  if (href) {
    return (
      <Link href={href} className={cls} onClick={onClick}>
        {body}
      </Link>
    );
  }
  if (onClick || radio) {
    return (
      <button
        type="button"
        className={cls}
        onClick={onClick}
        {...(radio ? { role: "radio", "aria-checked": radio.checked } : {})}
      >
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}
