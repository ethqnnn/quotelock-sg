import Link from "next/link";
import { FREE_JOB_LIMIT } from "@/lib/pipeline";

/** "7 of 10 free jobs left" with a 6px bar, linking to Upgrade. */
export function FreeJobsMeter({ left }: { left: number }) {
  const used = Math.min(FREE_JOB_LIMIT, FREE_JOB_LIMIT - left);
  return (
    <Link href="/app/upgrade" className="flex flex-col gap-2 rounded-[10px] px-1 py-1 hover:bg-surface/60">
      <span className="text-small text-sub">
        {left} of {FREE_JOB_LIMIT} free jobs left
      </span>
      <span className="block h-1.5 rounded-full bg-[#DCE3E1]" aria-hidden>
        <span className="block h-1.5 rounded-full bg-pine" style={{ width: `${(used / FREE_JOB_LIMIT) * 100}%` }} />
      </span>
      <span className="text-small font-bold text-pine">Upgrade for unlimited quotes</span>
    </Link>
  );
}
