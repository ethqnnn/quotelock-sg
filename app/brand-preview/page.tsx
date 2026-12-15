/**
 * TEMPORARY (Phase 1): compare the three candidate marks. Deleted once the owner picks one.
 */
import type { Metadata } from "next";
import { MARK_OPTIONS } from "@/components/brand/mark-options";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Brand preview (temporary)", robots: { index: false, follow: false } };

const SIZES = [16, 32, 180] as const;

function Backdrop({ dark, children, label }: { dark: boolean; children: React.ReactNode; label: string }) {
  return (
    <div className={`rounded-card p-5 ${dark ? "bg-neutral-900" : "bg-paper"} ring-1 ring-line`}>
      <p className={`mb-4 text-caption font-semibold ${dark ? "text-paper/70" : "text-ink-soft"}`}>{label}</p>
      {children}
    </div>
  );
}

export default function BrandPreviewPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-title font-extrabold text-ink">Pick the SlotLock SG mark</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Three options, each at 16px (browser tab), 32px and 180px (phone home screen), on light and dark backgrounds. At 16px a
        simplified version is used so it stays crisp. Temporary page: it is deleted once you choose.
      </p>

      <div className="mt-8 space-y-10">
        {MARK_OPTIONS.map(({ id, name, blurb, Mark }) => (
          <section key={id} className="rounded-card bg-surface p-5 shadow-card ring-1 ring-line" aria-labelledby={`opt-${id}`}>
            <h2 id={`opt-${id}`} className="font-display text-lead font-bold text-ink">
              Option {id}: {name}
            </h2>
            <p className="mt-1 text-ink-soft">{blurb}</p>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {[false, true].map((dark) => (
                <Backdrop key={String(dark)} dark={dark} label={dark ? "Dark background" : "Light background"}>
                  <div className="flex flex-wrap items-end gap-6">
                    {SIZES.map((s) => (
                      <figure key={s} className="flex flex-col items-center gap-2">
                        <Mark size={s} small={s <= 16} title={`Option ${id} at ${s}px`} />
                        <figcaption className={`text-caption ${dark ? "text-paper/60" : "text-ink-soft"}`}>{s}px</figcaption>
                      </figure>
                    ))}
                  </div>
                </Backdrop>
              ))}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <Backdrop dark={false} label="Browser tab">
                <div className="flex max-w-60 items-center gap-2 rounded-t-md bg-surface px-3 py-2 text-caption text-ink shadow-card">
                  <Mark size={16} small />
                  <span className="truncate">SlotLock SG: lock jobs with a…</span>
                </div>
              </Backdrop>
              <Backdrop dark label="Phone home screen">
                <div className="flex flex-col items-center gap-1.5">
                  <span className="overflow-hidden rounded-[22%]">
                    <Mark size={60} />
                  </span>
                  <span className="text-caption text-paper">SlotLock</span>
                </div>
              </Backdrop>
              <Backdrop dark={false} label="Lockup with wordmark">
                <div className="flex flex-col gap-3">
                  <Logo href={null} size="lg" mark={(px) => <Mark size={px} />} />
                  <Logo href={null} size="sm" mark={(px) => <Mark size={px} small={px <= 24} />} />
                </div>
              </Backdrop>
            </div>
            <div className="mt-4">
              <Backdrop dark label="Lockup on dark">
                <Logo href={null} size="md" tone="dark" mark={(px) => <Mark size={px} />} />
              </Backdrop>
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
