"use client";

import { StatusScreen } from "@/components/ui/status-screen";

export default function RootError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <StatusScreen kind="error" onRetry={reset} />;
}
