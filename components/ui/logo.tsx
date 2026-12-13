import { Lock } from "lucide-react";
import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 font-bold text-slate-900">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">
        <Lock size={16} aria-hidden />
      </span>
      <span>
        QuoteLock <span className="text-brand-600">SG</span>
      </span>
    </Link>
  );
}
