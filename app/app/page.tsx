import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AppPage, PageHeader } from "@/components/app/app-shell";
import { QuoteComposer } from "@/components/dashboard/quote-composer";
import { LiveQuoteBoard } from "@/components/dashboard/quote-board";
import { hasBusinessBasics } from "@/lib/business";
import { requireProfile } from "@/lib/db/auth";
import { listMyQuotes } from "@/lib/db/quotes";
import { publicEnv } from "@/lib/env";
import { canCreateQuote, groupFromParam } from "@/lib/pipeline";
import { clampPercent, parsePresets } from "@/lib/presets";
import { requestNowMs } from "@/lib/request-time";
import { chaseQuoteAction, createQuoteAction, ownerQuoteAction, saveBusinessAction } from "./actions";

export const metadata: Metadata = { title: "Quotes" };

const actions = { createQuote: createQuoteAction, ownerAction: ownerQuoteAction, recordChase: chaseQuoteAction, saveBusiness: saveBusinessAction };

export default async function QuotesPage({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const nowMs = await requestNowMs();
  const profile = await requireProfile();
  const quotes = await listMyQuotes();
  const linkBase = `${publicEnv.siteUrl()}/q/`;

  // First run: nothing to manage yet, so the quote form is the whole screen (no setup wall).
  if (quotes.length === 0) {
    return (
      <AppPage wide>
        <PageHeader title="Create your first quote" subtitle="Fill it in, tap Send, and WhatsApp opens with the message ready. About a minute." />
        <QuoteComposer
          actions={actions}
          companyName={profile.company_name ?? ""}
          presets={parsePresets(profile.service_presets)}
          depositPercent={clampPercent(profile.deposit_percent)}
          needsBusiness={!hasBusinessBasics(profile)}
          linkBase={linkBase}
          nowMs={nowMs}
          limitReached={!canCreateQuote(profile, new Date(nowMs))}
          upgradeHref="/app/upgrade"
          quotesHref="/app"
        />
      </AppPage>
    );
  }

  return (
    <AppPage wide>
      <PageHeader
        title="Quotes"
        subtitle={profile.company_name}
        action={
          <Link href="/app/new" className="btn btn-primary hidden shrink-0 lg:inline-flex">
            <Plus size={18} aria-hidden /> New quote
          </Link>
        }
      />
      <LiveQuoteBoard
        initialQuotes={quotes}
        initialNowMs={nowMs}
        actions={actions}
        companyName={profile.company_name ?? ""}
        linkBase={linkBase}
        previewBase="/q/"
        initialFilter={groupFromParam(sp.tab) ?? "all"}
      />
    </AppPage>
  );
}
