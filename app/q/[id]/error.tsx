"use client";

export default function QuoteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-5 py-12" role="alert">
      <h1 className="text-title font-bold">We could not load this quote</h1>
      <p className="text-sub">Please check your internet connection and try again.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-3 w-full">
        Try again
      </button>
    </main>
  );
}
