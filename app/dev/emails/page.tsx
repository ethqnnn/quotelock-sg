import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { devPagesEnabled } from "@/lib/dev-pages";
import { sampleEmails } from "./samples";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dev: emails", robots: { index: false, follow: false } };

/**
 * DEV ONLY (404 in production): every email on sample data. ?e=<name> shows one email full size
 * (what the screenshots use); ?text=1 shows its plain-text version.
 */
export default async function EmailsDevPage({ searchParams }: PageProps<"/dev/emails">) {
  if (!devPagesEnabled()) notFound();
  const sp = await searchParams;
  const emails = sampleEmails();
  const one = typeof sp.e === "string" ? emails.find((e) => e.name === sp.e) : undefined;
  if (one) {
    return sp.text === "1" ? (
      <pre className="p-5 text-small whitespace-pre-wrap">{`Subject: ${one.subject}\n\n${one.text ?? "(HTML only: pasted into Supabase)"}`}</pre>
    ) : (
      <iframe title={one.subject} srcDoc={one.html} className="h-[100dvh] w-full border-0" />
    );
  }
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-6">
      <h1 className="text-section font-bold">Emails</h1>
      <ul className="mt-3 flex flex-col">
        {emails.map((e) => (
          <li key={e.name} className="border-b border-line py-3">
            <a href={`?e=${e.name}`} className="font-bold text-pine">
              {e.name}
            </a>
            <span className="block text-secondary text-sub">{e.subject}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
