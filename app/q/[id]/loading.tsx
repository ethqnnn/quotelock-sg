export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-6" aria-busy="true" aria-label="Loading quote">
      <div className="mx-auto h-7 w-48 animate-pulse rounded bg-slate-200" />
      <div className="card h-48 animate-pulse bg-slate-100" />
      <div className="card h-80 animate-pulse bg-slate-100" />
    </main>
  );
}
