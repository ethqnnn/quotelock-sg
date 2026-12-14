"use client";

import { FileQuestion, Info } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CustomerQuoteView } from "@/components/customer/customer-quote-view";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { PrintButton } from "@/components/invoice/print-button";
import type { CustomerActionFn } from "@/lib/customer-types";
import { browserStorage, createDemoStore, type DemoStore } from "@/lib/demo-storage";
import type { PublicQuoteView } from "@/lib/types";
import { DemoBanner, DemoSkeleton } from "./demo-banner";

type Load = { status: "loading" } | { status: "missing" } | { status: "ok"; store: DemoStore; view: PublicQuoteView; prospectId: string | null; nowMs: number };

function useDemoQuote(id: string): Load {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  useEffect(() => {
    const store = createDemoStore(browserStorage());
    const view = store.view(id);
    const prospectId = store.read()?.params.prospectId ?? null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load from browser storage
    setLoad(view ? { status: "ok", store, view, prospectId, nowMs: Date.now() } : { status: "missing" });
  }, [id]);
  return load;
}

function Missing() {
  return (
    <>
      <DemoBanner prospectId={null} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10 text-center">
        <FileQuestion className="mx-auto text-slate-400" size={40} aria-hidden />
        <h1 className="mt-3 text-xl font-bold">Demo quote not found</h1>
        <p className="mt-2 text-slate-600">
          Demo quotes live only on the phone or computer that created them. Open the demo on this device to try it.
        </p>
        <Link href="/try" className="btn btn-primary mt-6 w-full">
          Open the demo
        </Link>
      </main>
    </>
  );
}

export function DemoCustomerPage({ id }: { id: string }) {
  const load = useDemoQuote(id);
  const onAction = useMemo<CustomerActionFn | null>(
    () => (load.status === "ok" ? async (quoteId, action) => load.store.customerAction(quoteId, action) : null),
    [load],
  );

  if (load.status === "missing") return <Missing />;
  return (
    <>
      <DemoBanner prospectId={load.status === "ok" ? load.prospectId : null} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <p className="mb-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
          This is what your customer sees. Demo only: please do not pay this QR code.
        </p>
        {load.status === "ok" && onAction ? (
          <CustomerQuoteView initialView={load.view} onAction={onAction} invoiceHref={`/try/q/${id}/invoice`} landingHref="/" nowMs={load.nowMs} />
        ) : (
          <DemoSkeleton />
        )}
        <Link href="/try" className="btn btn-outline mt-4 w-full">
          Back to demo dashboard
        </Link>
      </main>
    </>
  );
}

export function DemoInvoicePage({ id }: { id: string }) {
  const load = useDemoQuote(id);
  if (load.status === "missing") return <Missing />;
  return (
    <>
      <DemoBanner prospectId={load.status === "ok" ? load.prospectId : null} />
      <main className="flex-1 bg-slate-100 py-4 print:bg-white print:py-0">
        <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4">
          <Link href={`/try/q/${id}`} className="btn btn-ghost">
            Back to quote
          </Link>
          <PrintButton />
        </div>
        {load.status === "ok" ? (
          <InvoiceDocument view={load.view} nowMs={load.nowMs} />
        ) : (
          <div className="mx-auto max-w-[210mm] px-4">
            <DemoSkeleton />
          </div>
        )}
      </main>
    </>
  );
}
