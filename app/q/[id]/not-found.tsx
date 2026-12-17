export default function QuoteNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-5 py-12">
      <h1 className="text-title font-bold">Quote not found</h1>
      <p className="text-sub">
        This link may be mistyped or the quote was removed. Please ask your contractor to send the link again on WhatsApp.
      </p>
    </main>
  );
}
