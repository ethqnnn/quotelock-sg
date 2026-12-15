import { AppPage } from "./app-shell";

const block = "animate-pulse rounded-md bg-ink/[0.07]";

function Title() {
  return (
    <div className="mb-5 space-y-2" aria-hidden>
      <div className={`${block} h-8 w-40`} />
      <div className={`${block} h-4 w-56`} />
    </div>
  );
}

export function QuotesSkeleton() {
  return (
    <AppPage>
      <div aria-busy="true" aria-label="Loading your quotes">
        <Title />
        <div className="flex gap-2" aria-hidden>
          {[16, 28, 20, 20, 16].map((w, i) => (
            <div key={i} className={`${block} h-11 rounded-pill`} style={{ width: `${w * 4}px` }} />
          ))}
        </div>
        <div className="mt-6 space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="card space-y-3">
              <div className="flex justify-between">
                <div className={`${block} h-5 w-32`} />
                <div className={`${block} h-5 w-20`} />
              </div>
              <div className={`${block} h-4 w-3/4`} />
              <div className={`${block} h-11 w-full`} />
            </div>
          ))}
        </div>
      </div>
    </AppPage>
  );
}

export function ComposerSkeleton() {
  return (
    <AppPage wide>
      <div aria-busy="true" aria-label="Loading">
        <Title />
        <div className="space-y-5 lg:max-w-[calc(100%-380px)]" aria-hidden>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={`${block} h-11`} />
            <div className={`${block} h-11`} />
          </div>
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`${block} h-11 w-36 rounded-pill`} />
            ))}
          </div>
          <div className={`${block} h-11`} />
          <div className={`${block} h-11`} />
          <div className={`${block} h-14`} />
        </div>
      </div>
    </AppPage>
  );
}

export function MoneySkeleton() {
  return (
    <AppPage>
      <div aria-busy="true" aria-label="Loading">
        <Title />
        <div className="grid gap-3 sm:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="card space-y-2">
              <div className={`${block} h-4 w-24`} />
              <div className={`${block} h-8 w-28`} />
            </div>
          ))}
        </div>
        <div className={`${block} mt-6 h-40 w-full rounded-card`} aria-hidden />
      </div>
    </AppPage>
  );
}

export function PageSkeleton() {
  return (
    <AppPage>
      <div aria-busy="true" aria-label="Loading">
        <Title />
        <div className="space-y-4" aria-hidden>
          {[0, 1].map((i) => (
            <div key={i} className="card space-y-3">
              <div className={`${block} h-5 w-32`} />
              <div className={`${block} h-11 w-full`} />
              <div className={`${block} h-11 w-full`} />
            </div>
          ))}
        </div>
      </div>
    </AppPage>
  );
}
