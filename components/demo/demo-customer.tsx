"use client";

import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CustomerQuoteView } from "@/components/customer/customer-quote-view";
import { DemoI18n } from "@/components/i18n/demo-i18n";
import { useT } from "@/components/i18n/provider";
import { InvoiceDocument } from "@/components/invoice/invoice-document";
import { PrintButton } from "@/components/invoice/print-button";
import type { CustomerApi } from "@/lib/customer-types";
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
      <main className="mx-auto w-full max-w-md flex-1 px-5 py-10">
        <FileQuestion className="text-sub" size={36} aria-hidden />
        <h1 className="mt-3 text-title font-bold">Demo quote not found</h1>
        <p className="mt-2 text-sub">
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
  return (
    <DemoI18n>
      <DemoCustomer id={id} />
    </DemoI18n>
  );
}

function DemoCustomer({ id }: { id: string }) {
  const t = useT();
  const load = useDemoQuote(id);
  const api = useMemo<CustomerApi | null>(
    () =>
      load.status === "ok"
        ? {
            act: async (quoteId, action) => load.store.customerAction(quoteId, action),
            reslot: async (quoteId, key) => load.store.customerReslot(quoteId, key),
            // The demo stores no file, only that a screenshot was sent.
            sendProof: async (quoteId) => load.store.customerProof(quoteId),
          }
        : null,
    [load],
  );

  if (load.status === "missing") return <Missing />;
  return (
    <>
      <DemoBanner prospectId={load.status === "ok" ? load.prospectId : null} />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-4 pb-6 lg:pt-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-3 border-b border-line pb-3">
          <p className="text-secondary text-sub">{t.customer.demoNote}</p>
          <Link href="/try" className="inline-flex min-h-11 items-center text-secondary font-bold text-pine">
            {t.customer.backToDemo}
          </Link>
        </div>
        {load.status === "ok" && api ? (
          <CustomerQuoteView initialView={load.view} api={api} invoiceHref={`/try/q/${id}/invoice`} landingHref="/" nowMs={load.nowMs} />
        ) : (
          <DemoSkeleton />
        )}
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
      <main className="flex-1 bg-mist py-4 print:bg-white print:py-0">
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
