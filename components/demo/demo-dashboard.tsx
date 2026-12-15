"use client";

import { Lightbulb, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppPage, AppShell, PageHeader, type NavId } from "@/components/app/app-shell";
import { MoneyView } from "@/components/dashboard/money-view";
import { QuoteBoard } from "@/components/dashboard/quote-board";
import { QuoteComposer } from "@/components/dashboard/quote-composer";
import { SiteFooter } from "@/components/ui/site-footer";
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
  const [view, setView] = useState<"quotes" | "new" | "money">("quotes");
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

  function upsert(q: Quote) {
    setLoaded((l) => {
      if (!l) return l;
      const i = l.quotes.findIndex((x) => x.id === q.id);
      const quotes = i === -1 ? [q, ...l.quotes] : l.quotes.map((x) => (x.id === q.id ? q : x));
      return { ...l, quotes };
    });
  }

  const signupHref = params.prospectId ? `/login?p=${params.prospectId}` : "/login";
  const select = (id: NavId) => {
    if (id === "quotes" || id === "new" || id === "money") {
      setView(id);
      window.scrollTo({ top: 0 });
    }
  };

  return (
    <AppShell banner={<DemoBanner prospectId={params.prospectId} sticky={false} />} demo={{ active: view, onSelect: select, signupHref }}>
      {!loaded || !actions ? (
        <AppPage>
          <PageHeader title="Quotes" subtitle={params.company} />
          <DemoSkeleton />
        </AppPage>
      ) : view === "new" ? (
        <AppPage wide>
          <PageHeader title="New quote" subtitle="Try it: tap a service and a slot, then Send. WhatsApp opens a chat with your own number." />
          <QuoteComposer
            key={loaded.generation}
            actions={actions}
            companyName={params.company}
            presets={[...DEFAULT_PRESETS]}
            depositPercent={DEFAULT_DEPOSIT_PERCENT}
            needsBusiness={false}
            linkBase={`${loaded.origin}/try/q/`}
            nowMs={loaded.nowMs}
            onCreated={upsert}
            upgradeHref={signupHref}
            onViewQuotes={() => select("quotes")}
          />
        </AppPage>
      ) : view === "money" ? (
        <AppPage>
          <PageHeader title="Money" subtitle="Deposits in, balances to collect." />
          <MoneyView quotes={loaded.quotes} nowMs={loaded.nowMs} companyName={params.company} linkBase={`${loaded.origin}/try/q/`} />
        </AppPage>
      ) : (
        <AppPage wide>
          <PageHeader
            title="Quotes"
            subtitle={params.company}
            action={
              <button type="button" className="btn btn-ghost -mr-2 shrink-0 px-3 text-sm" onClick={reset}>
                <RotateCcw size={16} aria-hidden /> Reset
              </button>
            }
          />
          <details className="card mb-5" open>
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-ink">
              <Lightbulb size={18} className="text-wait" aria-hidden /> Try it in 60 seconds
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink">
              <li>
                Tap <strong>Preview</strong> on any job to see what your customer gets: the PayNow QR and the &ldquo;I have paid&rdquo;
                button.
              </li>
              <li>
                Tick <strong>Pretend a day has passed</strong> to see quotes with no reply move to Needs action, with a one-tap WhatsApp
                chase.
              </li>
              <li>
                Confirm Mr Rajan&apos;s deposit, mark jobs done, then open <strong>Money</strong> to see who still owes you.
              </li>
            </ol>
            <p className="mt-2 text-xs text-ink-soft">
              Everything stays on this phone. Nothing is sent to customers, and WhatsApp buttons open a chat with your own number.
            </p>
          </details>
          <QuoteBoard
            key={loaded.generation}
            quotes={loaded.quotes}
            nowMs={loaded.nowMs}
            onUpdated={upsert}
            actions={actions}
            companyName={params.company}
            linkBase={`${loaded.origin}/try/q/`}
            previewBase="/try/q/"
            demo
          />
        </AppPage>
      )}
      <SiteFooter />
    </AppShell>
  );
}
