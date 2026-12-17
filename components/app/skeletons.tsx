"use client";

import { useT } from "@/components/i18n/provider";
import { AppPage } from "./app-shell";

const block = "animate-pulse rounded-btn bg-mist";

function Title({ w = "w-48" }: { w?: string }) {
  return <div className={`${block} mb-6 h-8 ${w}`} aria-hidden />;
}

function Rows({ n = 3 }: { n?: number }) {
  return (
    <div className="flex flex-col" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-2 border-b border-line py-4">
          <div className="flex justify-between">
            <div className={`${block} h-5 w-32`} />
            <div className={`${block} h-5 w-16`} />
          </div>
          <div className={`${block} h-4 w-3/4`} />
          <div className={`${block} h-12 w-full`} />
        </div>
      ))}
    </div>
  );
}

/** Home: greeting, figure, Needs you rows and the board. */
export function HomeSkeleton() {
  const loading = useT().common.loading;
  return (
    <AppPage wide>
      <div aria-busy="true" aria-label={loading}>
        <Title />
        <div className={`${block} mb-8 h-14 w-44`} aria-hidden />
        <Rows n={2} />
        <div className="mt-8 grid grid-cols-[58px_repeat(3,minmax(0,1fr))] gap-1.5" aria-hidden>
          {Array.from({ length: 20 }, (_, i) => (
            <div key={i} className={`${block} h-[46px] rounded-cell ${i % 4 === 0 ? "opacity-0" : ""}`} />
          ))}
        </div>
      </div>
    </AppPage>
  );
}

export function QuotesSkeleton() {
  const loading = useT().common.loading;
  return (
    <AppPage>
      <div aria-busy="true" aria-label={loading}>
        <Title w="w-32" />
        <div className="flex gap-2" aria-hidden>
          {[16, 28, 20, 20, 16].map((w, i) => (
            <div key={i} className={`${block} h-11`} style={{ width: `${w * 4}px` }} />
          ))}
        </div>
        <div className="mt-6">
          <Rows />
        </div>
      </div>
    </AppPage>
  );
}

export function ComposerSkeleton() {
  const loading = useT().common.loading;
  return (
    <main className="mx-auto w-full max-w-xl px-5 pt-4 lg:pt-10">
      <div aria-busy="true" aria-label={loading} className="flex flex-col gap-6">
        <div className="flex items-center gap-4" aria-hidden>
          <div className="size-11 animate-pulse rounded-full bg-mist" />
          <div className={`${block} h-1 flex-1`} />
        </div>
        <div className={`${block} h-8 w-52`} aria-hidden />
        <div className={`${block} h-14`} aria-hidden />
        <div className={`${block} h-14`} aria-hidden />
      </div>
    </main>
  );
}

export function MoneySkeleton() {
  const loading = useT().common.loading;
  return (
    <AppPage>
      <div aria-busy="true" aria-label={loading}>
        <Title w="w-28" />
        <div className="grid grid-cols-2 gap-4" aria-hidden>
          <div className={`${block} h-16`} />
          <div className={`${block} h-16`} />
        </div>
        <div className="mt-6">
          <Rows n={2} />
        </div>
      </div>
    </AppPage>
  );
}

export function PageSkeleton() {
  const loading = useT().common.loading;
  return (
    <AppPage>
      <div aria-busy="true" aria-label={loading}>
        <Title />
        <div className="flex flex-col gap-4" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} h-13 w-full`} />
          ))}
        </div>
      </div>
    </AppPage>
  );
}
