export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="grid gap-2 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-16 animate-pulse bg-slate-100" />
        ))}
      </div>
      <div className="card h-96 animate-pulse bg-slate-100" />
      <div className="card h-32 animate-pulse bg-slate-100" />
    </div>
  );
}
