import { Download, Mail, MessageCircle, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/ui/copy-button";
import { getEventFunnel, listProspects, type FunnelCounts } from "@/lib/db/prospects";
import { publicEnv } from "@/lib/env";
import { formatSgPhoneDisplay } from "@/lib/phone";
import {
  demoLink,
  filterAndSortProspects,
  prospectStatus,
  PROSPECT_SORTS,
  PROSPECT_STATUS_LABEL,
  PROSPECT_STATUSES,
  type ProspectSort,
  type ProspectStatus,
  type ProspectWithPlan,
} from "@/lib/prospects";
import { formatSgDate, formatSgDateTime } from "@/lib/time";
import { mailtoLink, outreachMessages } from "@/lib/templates";
import { waLink } from "@/lib/whatsapp";
import { setContactedAction } from "./actions";
import { AddProspectForm, BulkImportForm } from "./forms";

export const metadata: Metadata = { title: "Prospects", robots: { index: false, follow: false } };

const STATUS_STYLE: Record<ProspectStatus, string> = {
  not_contacted: "bg-slate-100 text-slate-700",
  contacted: "bg-brand-100 text-brand-700",
  opened: "bg-amber-100 text-amber-800",
  signed_up: "bg-green-100 text-green-800",
  paying: "bg-green-600 text-white",
};

function pct(n: number, of: number): string {
  return of > 0 ? `${Math.round((n / of) * 100)}%` : "–";
}

function FunnelSteps({ title, steps, highlight }: { title: string; steps: { label: string; value: number }[]; highlight?: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-600">{title}</h3>
      <ol className="mt-2 grid grid-cols-2 gap-2 sm:auto-cols-fr sm:grid-flow-col">
        {steps.map((s, i) => (
          <li key={s.label} className={`rounded-xl border p-3 ${s.label === highlight ? "border-brand-600 bg-brand-50" : "border-slate-200"}`}>
            <p className="text-xs text-slate-600">{s.label}</p>
            <p className="text-2xl font-bold tabular-nums">{s.value}</p>
            {i > 0 && <p className="text-xs text-slate-500">{pct(s.value, steps[i - 1].value)} of previous</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Funnel({ prospects, events }: { prospects: ProspectWithPlan[]; events: FunnelCounts }) {
  // A prospect who reached a later stage also passed the earlier ones (e.g. opened without being marked contacted).
  const reached = (min: ProspectStatus) =>
    prospects.filter((p) => PROSPECT_STATUSES.indexOf(prospectStatus(p)) >= PROSPECT_STATUSES.indexOf(min)).length;
  return (
    <section className="card space-y-4" aria-labelledby="funnel-title">
      <h2 id="funnel-title" className="font-bold">
        Funnel
      </h2>
      <FunnelSteps
        title="Outreach (prospects)"
        steps={[
          { label: "Added", value: prospects.length },
          { label: "Contacted", value: reached("contacted") },
          { label: "Opened demo", value: reached("opened") },
          { label: "Signed up", value: reached("signed_up") },
          { label: "Paying", value: reached("paying") },
        ]}
      />
      <FunnelSteps
        title="All contractors (from events)"
        highlight="Sent first real quote"
        steps={[
          { label: "Signed up", value: events.signup },
          { label: "Sent first real quote", value: events.first_quote_sent },
          { label: "First deposit confirmed", value: events.first_deposit_confirmed },
          { label: "Upgraded", value: events.upgrade },
        ]}
      />
      <p className="text-xs text-slate-500">
        Key activation metric: <strong>sent first real quote to a customer</strong>. Each contractor is counted once per step.
      </p>
    </section>
  );
}

function ProspectCard({ p, siteUrl }: { p: ProspectWithPlan; siteUrl: string }) {
  const status = prospectStatus(p);
  const link = demoLink(siteUrl, p);
  const messages = outreachMessages({ company: p.company, demoLink: link, trade: p.trade });

  return (
    <li className="card space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{p.company}</p>
          <p className="text-sm text-slate-600">
            {[p.trade, p.uen, p.phone ? formatSgPhoneDisplay(p.phone) : null, p.email].filter(Boolean).join(" · ") || "No contact details"}
          </p>
          <p className="text-xs text-slate-500">
            Added {formatSgDate(p.created_at)}
            {p.contacted_at && ` · contacted ${formatSgDate(p.contacted_at)}`}
            {p.first_opened_at && ` · first opened ${formatSgDateTime(p.first_opened_at)}, ${p.open_count} open(s)`}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>{PROSPECT_STATUS_LABEL[status]}</span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input className="input flex-1 text-sm" value={link} readOnly aria-label={`Demo link for ${p.company}`} />
        <CopyButton text={link} label="Copy link" />
      </div>

      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-brand-700">Outreach messages</summary>
        <div className="mt-2 space-y-3">
          {messages.map((m) => {
            const href = m.channel === "email" ? mailtoLink(p.email, m.subject ?? "", m.body) : waLink(p.phone, m.body);
            return (
              <div key={m.id} className="rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-semibold">{m.label}</p>
                {m.subject && <p className="mt-1 text-sm text-slate-700">Subject: {m.subject}</p>}
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-700">{m.body}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <a href={href} target="_blank" rel="noopener noreferrer" className={m.channel === "email" ? "btn btn-primary" : "btn btn-wa"}>
                    {m.channel === "email" ? <Mail size={18} aria-hidden /> : <MessageCircle size={18} aria-hidden />}
                    {m.channel === "email" ? "Open email" : "WhatsApp"}
                  </a>
                  <CopyButton text={m.subject ? `${m.subject}\n\n${m.body}` : m.body} />
                </div>
              </div>
            );
          })}
        </div>
      </details>

      <form action={setContactedAction}>
        <input type="hidden" name="id" value={p.id} />
        <input type="hidden" name="contacted" value={p.contacted_at ? "0" : "1"} />
        <button type="submit" className={`btn w-full ${p.contacted_at ? "btn-ghost text-sm text-slate-500" : "btn-outline"}`}>
          {p.contacted_at ? "Undo contacted" : "Mark contacted"}
        </button>
      </form>
    </li>
  );
}

export default async function ProspectsPage({ searchParams }: PageProps<"/admin/prospects">) {
  const sp = await searchParams;
  const status: ProspectStatus | "all" = PROSPECT_STATUSES.find((s) => s === sp.status) ?? "all";
  const sort: ProspectSort = PROSPECT_SORTS.find((s) => s.id === sp.sort)?.id ?? "newest";
  const [all, events] = await Promise.all([listProspects(), getEventFunnel()]);
  const visible = filterAndSortProspects(all, status, sort);
  const siteUrl = publicEnv.siteUrl();

  const counts = Object.fromEntries(PROSPECT_STATUSES.map((s) => [s, all.filter((p) => prospectStatus(p) === s).length])) as Record<ProspectStatus, number>;
  const href = (next: { status?: string; sort?: string }) => {
    const q = new URLSearchParams();
    const st = next.status ?? status;
    const so = next.sort ?? sort;
    if (st !== "all") q.set("status", st);
    if (so !== "newest") q.set("sort", so);
    const s = q.toString();
    return s ? `/admin/prospects?${s}` : "/admin/prospects";
  };
  const chip = (active: boolean) => `chip whitespace-nowrap ${active ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <Users size={22} aria-hidden /> Prospects
        </h1>
        <a href="/api/admin/prospects/export" className="btn btn-outline" download>
          <Download size={18} aria-hidden /> Export CSV
        </a>
      </div>

      <Funnel prospects={all} events={events} />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card" aria-labelledby="add-title">
          <h2 id="add-title" className="mb-3 font-bold">
            Add one prospect
          </h2>
          <AddProspectForm />
        </section>
        <section className="card" aria-labelledby="bulk-title">
          <h2 id="bulk-title" className="mb-3 font-bold">
            Bulk add
          </h2>
          <BulkImportForm />
        </section>
      </div>

      <section aria-labelledby="list-title" className="space-y-3">
        <h2 id="list-title" className="text-lg font-bold">
          {visible.length} prospect(s)
        </h2>
        <div className="-mx-4 overflow-x-auto px-4" aria-label="Filter by status">
          <div className="flex w-max gap-2">
            <Link href={href({ status: "all" })} className={chip(status === "all")} aria-current={status === "all" ? "page" : undefined}>
              All <span className="ml-1.5 text-xs">{all.length}</span>
            </Link>
            {PROSPECT_STATUSES.map((s) => (
              <Link key={s} href={href({ status: s })} className={chip(status === s)} aria-current={status === s ? "page" : undefined}>
                {PROSPECT_STATUS_LABEL[s]} <span className="ml-1.5 text-xs">{counts[s]}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-600">Sort:</span>
          {PROSPECT_SORTS.map((s) => (
            <Link key={s.id} href={href({ sort: s.id })} className={chip(sort === s.id)} aria-current={sort === s.id ? "page" : undefined}>
              {s.label}
            </Link>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className="card py-8 text-center text-sm text-slate-500">
            {all.length === 0 ? "No prospects yet. Add one above, or paste a CSV." : "No prospects with this status."}
          </div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {visible.map((p) => (
              <ProspectCard key={p.id} p={p} siteUrl={siteUrl} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
