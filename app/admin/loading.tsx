export default function AdminLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="card h-32 animate-pulse bg-slate-100" />
      <div className="card h-64 animate-pulse bg-slate-100" />
    </div>
  );
}
