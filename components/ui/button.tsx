import { LoaderCircle, type LucideIcon } from "lucide-react";

export type ButtonVariant = "primary" | "tonal" | "white" | "ghost" | "danger";

/**
 * Button classes, for links styled as buttons. `primary` is the ONE pine button on a screen (56px);
 * everything else is `tonal` (tint, pine text, 44 to 52px) or `ghost` (sub-colour text).
 */
export function buttonClass(variant: ButtonVariant = "tonal", extra = ""): string {
  return `btn btn-${variant} ${extra}`.trim();
}

/** A real <button> with an optional leading icon and a busy spinner. Defaults to type="button". */
export function Button({
  variant = "tonal",
  icon: Icon,
  busy = false,
  className = "",
  children,
  type = "button",
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; icon?: LucideIcon; busy?: boolean }) {
  return (
    <button type={type} className={buttonClass(variant, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <LoaderCircle size={20} className="animate-spin" aria-hidden /> : Icon ? <Icon size={20} aria-hidden /> : null}
      {children}
    </button>
  );
}
