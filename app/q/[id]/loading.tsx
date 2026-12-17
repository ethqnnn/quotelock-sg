export default function Loading() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 pt-5 pb-6 lg:pt-10" aria-busy="true" aria-label="Loading quote">
      <div className="flex items-center gap-3" aria-hidden>
        <div className="size-11 animate-pulse rounded-btn bg-mist" />
        <div className="h-5 w-44 animate-pulse rounded-btn bg-mist" />
      </div>
      <div className="h-16 w-4/5 animate-pulse rounded-btn bg-mist" aria-hidden />
      <div className="h-24 animate-pulse rounded-primary bg-mist" aria-hidden />
      <div className="h-80 animate-pulse rounded-panel bg-mist" aria-hidden />
    </main>
  );
}
