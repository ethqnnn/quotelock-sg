"use client";

import { DeviceI18n } from "@/components/i18n/demo-i18n";
import { useT } from "@/components/i18n/provider";
import { color, radius } from "@/lib/tokens";

/**
 * Replaces the whole page, root layout included, so no stylesheet or web font is loaded: inline styles
 * from the design tokens and the phone's own font. Device language, like the other error pages.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-SG">
      <body style={{ margin: 0, background: color.surface, color: color.ink, fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
        <DeviceI18n>
          <Body reset={reset} />
        </DeviceI18n>
      </body>
    </html>
  );
}

function Body({ reset }: { reset: () => void }) {
  const e = useT().errors;
  return (
    <main role="alert" style={{ maxWidth: 448, margin: "0 auto", padding: "48px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
      <h1 style={{ fontSize: 26, lineHeight: 1.2, margin: 0 }}>{e.errorTitle}</h1>
      <p style={{ fontSize: 17, color: color.sub, margin: 0 }}>{e.errorSub}</p>
      <button
        type="button"
        onClick={reset}
        style={{ marginTop: 12, minHeight: 52, border: 0, borderRadius: radius.primary, background: color.pine, color: color.surface, fontSize: 17, fontWeight: 700, cursor: "pointer" }}
      >
        {e.tryAgain}
      </button>
      <a href="/support" style={{ minHeight: 44, display: "inline-flex", alignItems: "center", color: color.pine, fontWeight: 700, fontSize: 17 }}>
        {e.help}
      </a>
    </main>
  );
}
