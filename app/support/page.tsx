import { Mail, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { SiteFooter } from "@/components/ui/site-footer";
import { BRAND_NAME, BRAND_SHORT, PRIVACY_EMAIL, SUPPORT_EMAIL, supportWhatsAppNumber } from "@/lib/brand";
import { formatSgPhoneDisplay } from "@/lib/phone";
import { waLink } from "@/lib/whatsapp";

export const metadata: Metadata = pageMeta({
  title: "Help and support",
  description: `Get help with ${BRAND_NAME}: PayNow QR codes, payments, sign-in links, cancelling and UEN verification.`,
  path: "/support",
});

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "My customer's banking app will not scan the PayNow QR",
    a: (
      <>
        <p>
          Ask your customer to scan from inside their banking app (for example &quot;Scan &amp; Pay&quot; or &quot;PayNow QR&quot;), not with
          the phone camera. Turning screen brightness up helps when the QR is shown on another phone.
        </p>
        <p>
          If it still fails, check your PayNow details in <Link href="/app/settings">Settings</Link>: the UEN or mobile number must be
          the one actually registered for PayNow with your bank. A typo means the bank cannot find the payee.
        </p>
        <p>
          As a fallback, your customer can tap <strong>Copy PayNow ID</strong> on the quote page and pay by entering the ID and
          amount by hand, using the invoice number shown as &quot;Ref&quot; on the quote page as the payment reference.
        </p>
      </>
    ),
  },
  {
    q: "My customer paid, but the job is not showing as paid",
    a: (
      <>
        <p>
          {BRAND_SHORT} never sees your bank account. PayNow goes straight from your customer to you, so the job only changes when
          someone taps a button.
        </p>
        <ul>
          <li>
            If your customer tapped <strong>I Have PayNow&apos;d</strong>, the job is in <strong>Awaiting Confirmation</strong>.
            Check your bank app, then tap <strong>Received</strong>.
          </li>
          <li>
            If they paid without tapping it, find the job under <strong>Ghosted Quotes</strong> or <strong>All Jobs</strong> and tap{" "}
            <strong>Deposit received, lock slot</strong>.
          </li>
          <li>
            For the remaining balance, open <strong>Unpaid Balances</strong> and tap <strong>Mark Fully Paid</strong> once the money
            is in your account.
          </li>
        </ul>
        <p>Always check your own bank app first. A customer&apos;s tap is only a message, not proof of payment.</p>
      </>
    ),
  },
  {
    q: "The sign-in link is not arriving",
    a: (
      <>
        <ul>
          <li>Wait a minute, then check your Spam, Junk and Promotions folders.</li>
          <li>Check the email address for typos and request a new link.</li>
          <li>Each link works once and expires after 1 hour. Use the newest email if you asked more than once.</li>
          <li>For security you can request up to 5 links in 10 minutes. If you hit the limit, wait 10 minutes and try again.</li>
        </ul>
        <p>
          Still nothing? Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the address you sign in with.
        </p>
      </>
    ),
  },
  {
    q: "How do I cancel my subscription?",
    a: (
      <>
        <p>
          Go to <Link href="/app/settings">Settings</Link> &gt; Billing &gt; <strong>Manage billing, cancel or change plan</strong>.
          This opens Stripe&apos;s secure billing page, where you can cancel, switch plan, update your card and download invoices.
        </p>
        <p>
          Your plan stays active until the end of the period you have paid for, then it is not renewed. Your jobs and customer pages
          keep working on the free plan. Fees already paid are not refunded, except as set out in our{" "}
          <Link href="/terms">Terms</Link>.
        </p>
      </>
    ),
  },
  {
    q: "My UEN will not verify",
    a: (
      <>
        <p>
          We check your UEN against ACRA&apos;s public records. It shows as verified only when ACRA lists it as registered or live.
        </p>
        <ul>
          <li>Check the UEN for typos (for example 202234567K, with the letter at the end).</li>
          <li>A newly registered business can take a few days to appear in ACRA&apos;s public dataset.</li>
          <li>
            If ACRA&apos;s records could not be reached, your UEN is saved as unverified. Open <Link href="/app/settings">Settings</Link>{" "}
            and tap Save again later to retry.
          </li>
        </ul>
        <p>An unverified UEN does not stop you sending quotes or getting paid; it only hides the verified badge on your quotes.</p>
      </>
    ),
  },
  {
    q: "How do I export my data or delete my account?",
    a: (
      <p>
        In <Link href="/app/settings">Settings</Link> &gt; Your data, tap <strong>Export my data (CSV)</strong> to download every job.
        <strong> Delete my account</strong> on the same page permanently deletes your account and jobs and cancels any subscription.
        For other personal data requests under the PDPA, email <a href={`mailto:${PRIVACY_EMAIL}`}>{PRIVACY_EMAIL}</a>.
      </p>
    ),
  },
];

export default function SupportPage() {
  const wa = supportWhatsAppNumber();
  return (
    <>
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-2">
        <Logo />
        <Link href="/app" className="btn btn-ghost">
          My jobs
        </Link>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16">
        <h1 className="text-2xl font-bold">Help and support</h1>
        <p className="mt-2 text-slate-600">
          Most answers are below. If you are stuck, contact us and a real person will reply, usually within one working day.
        </p>

        <section className="card mt-6 space-y-3" aria-labelledby="contact-title">
          <h2 id="contact-title" className="font-bold">
            Contact us
          </h2>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="btn btn-outline w-full">
            <Mail size={18} aria-hidden /> {SUPPORT_EMAIL}
          </a>
          {wa ? (
            <a
              href={waLink(wa, `Hi ${BRAND_NAME}, I need help with: `)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-wa w-full"
            >
              <MessageCircle size={18} aria-hidden /> WhatsApp {formatSgPhoneDisplay(wa)}
            </a>
          ) : (
            <p className="text-sm text-slate-500">WhatsApp support is coming soon. For now, please email us.</p>
          )}
          <p className="text-sm text-slate-600">
            Homeowners: questions about a quote, a job or a payment should go to the business that sent you the quote. {BRAND_SHORT}{" "}
            never receives or holds your payment.
          </p>
        </section>

        <section className="mt-8" aria-labelledby="faq-title">
          <h2 id="faq-title" className="text-lg font-bold">
            Common questions
          </h2>
          <div className="mt-3 space-y-3">
            {FAQ.map((f) => (
              <details key={f.q} className="card">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{f.q}</summary>
                <div className="mt-2 space-y-2 leading-relaxed text-slate-700 [&_a]:underline [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
                  {f.a}
                </div>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
