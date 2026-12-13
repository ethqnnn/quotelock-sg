import { SearchX } from "lucide-react";

export default function QuoteNotFound() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-12 text-center">
      <SearchX className="mx-auto text-slate-400" size={40} aria-hidden />
      <h1 className="mt-3 text-xl font-bold">Quote not found</h1>
      <p className="mt-2 text-slate-600">
        This link may be mistyped or the quote was removed. Please ask your contractor to send the link again on WhatsApp.
      </p>
    </main>
  );
}
