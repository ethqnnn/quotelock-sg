"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-SG">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24, textAlign: "center" }}>
        <h1>Something went wrong</h1>
        <p>Please check your connection and try again.</p>
        <button type="button" onClick={reset} style={{ minHeight: 44, padding: "8px 20px", marginTop: 16 }}>
          Try again
        </button>
      </body>
    </html>
  );
}
