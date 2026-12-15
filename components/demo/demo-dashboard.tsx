"use client";

import { Lightbulb, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import type { DashboardActions } from "@/lib/dashboard-types";
import { browserStorage, createDemoStore, DEMO_STORAGE_KEY, demoSignature, type DemoStore } from "@/lib/demo-storage";
import { DEFAULT_DEPOSIT_PERCENT, DEFAULT_PRESETS } from "@/lib/presets";
import type { DemoParams } from "@/lib/prospects";
import type { Quote } from "@/lib/types";
import { DemoBanner, DemoSkeleton } from "./demo-banner";

interface Loaded {
  store: DemoStore;
  quotes: Quote[];
  origin: string;
  nowMs: number;
  generation: number;
}

/** Tell the server a prospect opened their demo, once per browser session. Never blocks the demo. */
function trackOpen(prospectId: string | null) {
  if (!prospectId) return;
  try {
    const key = `ql:demo-opened:${prospectId}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Session storage blocked: still record the open.
  }
  fetch("/api/demo/open", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p: prospectId }),
    keepalive: true,
  }).catch(() => undefined);
}

export function DemoDashboard({ params }: { params: DemoParams }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const signature = demoSignature(params);

  useEffect(() => {
    const store = createDemoStore(browserStorage());
    const state = store.open(params);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load from browser storage
    setLoaded({ store, quotes: state.quotes, origin: window.location.origin, nowMs: Date.now(), generation: 0 });
    trackOpen(params.prospectId);

    // The customer view opens in another tab; reflect its taps here.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== DEMO_STORAGE_KEY) return;
      const s = store.read();
      if (s) setLoaded((prev) => (prev ? { ...prev, quotes: s.quotes } : prev));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
    // `signature` captures every field of `params`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const actions = useMemo<DashboardActions | null>(() => {
    if (!loaded) return null;
    const { store } = loaded;
    return {
      createQuote: async (input) => store.createQuote(input),
      ownerAction: async (id, action) => store.ownerAction(id, action),
      recordChase: async (id) => store.recordChase(id),
      // The demo business is always complete, so the first-send sheet never appears here.
      saveBusiness: async () => ({ ok: true }),
    };
  }, [loaded]);

  function reset() {
    if (!loaded || !window.confirm("Start the demo again with fresh sample jobs?")) return;
    const state = loaded.store.reset(params);
    setLoaded({ ...loaded, quotes: state.quotes, nowMs: Date.now(), generation: loaded.generation + 1 });
  }

  return (
    <>
      <DemoBanner prospectId={params.prospectId} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold">{params.company}</h1>
          <button type="button" className="btn btn-ghost px-3 text-sm" onClick={reset} disabled={!loaded}>
            <RotateCcw size={16} aria-hidden /> Reset demo
          </button>
        </div>

        <details className="card mb-4" open>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            <Lightbulb size={18} className="text-amber-600" aria-hidden /> Try it in 60 seconds
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>
              Tap <strong>Preview Customer View</strong> on any job to see what your customer gets: the PayNow QR and the
              &ldquo;I Have PayNow&apos;d&rdquo; button.
            </li>
            <li>
              Tick <strong>Simulate older than 24h</strong> to see ghosted quotes turn amber and red, with a one-tap WhatsApp chase.
            </li>
            <li>
              Confirm Mr Rajan&apos;s deposit, mark jobs done, and open the <strong>PDF Invoice</strong> and the warranty card.
            </li>
          </ol>
          <p className="mt-2 text-xs text-slate-500">
            Everything stays on this phone. Nothing is sent to customers, and WhatsApp buttons open a chat with your own number.
          </p>
        </details>

        {loaded && actions ? (
          <DashboardView
            key={loaded.generation}
            initialQuotes={loaded.quotes}
            actions={actions}
            companyName={params.company}
            presets={[...DEFAULT_PRESETS]}
            depositPercent={DEFAULT_DEPOSIT_PERCENT}
            needsBusiness={false}
            linkBase={`${loaded.origin}/try/q/`}
            previewBase="/try/q/"
            initialNowMs={loaded.nowMs}
            upgradeHref={params.prospectId ? `/login?p=${params.prospectId}` : "/login"}
            demo
          />
        ) : (
          <DemoSkeleton />
        )}
      </main>
    </>
  );
}
