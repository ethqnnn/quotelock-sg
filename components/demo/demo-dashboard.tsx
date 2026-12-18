"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppPage, AppShell } from "@/components/app/app-shell";
import { HomeView } from "@/components/app/home-view";
import { MoneyView } from "@/components/app/money-view";
import { NewQuoteFlow } from "@/components/app/new-quote-flow";
import { QuotesView } from "@/components/app/quotes-view";
import { RoutesProvider, type AppRoutes, type AppView } from "@/components/app/routes";
import { DemoI18n } from "@/components/i18n/demo-i18n";
import { useT } from "@/components/i18n/provider";
import { SiteFooter } from "@/components/ui/site-footer";
import type { DashboardActions } from "@/lib/dashboard-types";
import { browserStorage, createDemoStore, DEMO_STORAGE_KEY, demoSignature, type DemoStore } from "@/lib/demo-storage";
import { DEFAULT_DEPOSIT_PERCENT, DEFAULT_PRESETS } from "@/lib/presets";
import type { DemoParams } from "@/lib/prospects";
import type { Slot } from "@/lib/slots";
import { HOUR_MS } from "@/lib/time";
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

/**
 * The no-signup demo: the real Home, Quotes, New quote and Money screens on sample jobs kept in
 * localStorage. Tabs switch views in place (RoutesProvider), so nothing loads from the server.
 */
export function DemoDashboard({ params }: { params: DemoParams }) {
  return (
    <DemoI18n>
      <Demo params={params} />
    </DemoI18n>
  );
}

function Demo({ params }: { params: DemoParams }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [view, setView] = useState<AppView>("home");
  const [newSlot, setNewSlot] = useState<Slot | null>(null);
  const [newKey, setNewKey] = useState(0);
  const [simulateOld, setSimulateOld] = useState(false);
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
      savePresets: async (presets) => store.savePresets(presets),
      markReminded: async (id) => store.markReminded(id),
    };
  }, [loaded]);

  const routes = useMemo<AppRoutes>(
    () => ({
      href: (v) => `/try#${v}`,
      go: (v, opts) => {
        if (v === "settings") return;
        if (v === "new") {
          setNewSlot(opts?.slot ?? null);
          setNewKey((k) => k + 1);
        }
        setView(v);
        window.scrollTo({ top: 0 });
      },
    }),
    [],
  );

  function reset() {
    if (!loaded || !window.confirm(t.demo.confirmReset)) return;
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
  const linkBase = loaded ? `${loaded.origin}/try/q/` : "/try/q/";
  const ctx =
    loaded && actions
      ? { actions, companyName: params.company, linkBase, previewBase: "/try/q/", nowMs: loaded.nowMs, offsetMs: simulateOld ? 30 * HOUR_MS : 0, groupByName: true }
      : null;
  const draftOptions = actions
    ? {
        actions,
        companyName: params.company,
        // Edited from New quote's ⋯ menu and kept with the demo (localStorage).
        presets: loaded?.store.read()?.presets ?? [...DEFAULT_PRESETS],
        depositPercent: DEFAULT_DEPOSIT_PERCENT,
        needsBusiness: false,
        linkBase,
        onCreated: upsert,
      }
    : null;

  const intro = (
    <section className="panel flex flex-col gap-3" aria-label={t.demo.tryAria}>
      <p className="text-base">
        <strong>{t.demo.tryIt}</strong> {t.demo.tryBody}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-secondary font-medium">
          <input type="checkbox" className="size-5 accent-pine" checked={simulateOld} onChange={(e) => setSimulateOld(e.target.checked)} />
          {t.demo.pretend}
        </label>
        <button type="button" className="btn btn-ghost -mr-2 px-3 text-secondary" onClick={reset}>
          <RotateCcw size={16} aria-hidden /> {t.demo.startAgain}
        </button>
      </div>
    </section>
  );

  return (
    <RoutesProvider routes={routes}>
      <AppShell businessName={params.company} banner={<DemoBanner prospectId={params.prospectId} />} demo={{ view, signupHref }}>
        {!loaded || !ctx || !draftOptions ? (
          <AppPage wide>
            <DemoSkeleton />
          </AppPage>
        ) : view === "new" ? (
          <NewQuoteFlow
            key={`${loaded.generation}-${newKey}`}
            quotes={loaded.quotes}
            nowMs={loaded.nowMs}
            upgradeHref={signupHref}
            canEditPrices={false}
            draftOptions={{ ...draftOptions, initialSlot: newSlot }}
          />
        ) : view === "money" ? (
          <MoneyView quotes={loaded.quotes} nowMs={loaded.nowMs} companyName={params.company} linkBase={linkBase} />
        ) : view === "quotes" ? (
          <QuotesView key={loaded.generation} quotes={loaded.quotes} ctx={ctx} onUpdated={upsert} />
        ) : (
          <HomeView key={loaded.generation} quotes={loaded.quotes} ctx={ctx} onUpdated={upsert} draftOptions={draftOptions} upgradeHref={signupHref} intro={intro} />
        )}
        <div className="hidden lg:block">
          <SiteFooter />
        </div>
      </AppShell>
    </RoutesProvider>
  );
}
