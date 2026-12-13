"use client";

import { TriangleAlert } from "lucide-react";

export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-16 text-center" role="alert">
      <TriangleAlert className="mx-auto text-amber-600" size={40} aria-hidden />
      <h1 className="mt-3 text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-slate-600">Please check your connection and try again.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-6 w-full">
        Try again
      </button>
    </main>
  );
}
