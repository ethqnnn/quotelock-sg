import { ChevronDown, Mail, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { proseClass } from "@/components/ui/legal-page";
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
          Ask your customer to scan from inside their banking app (its PayNow or &quot;Scan &amp; Pay&quot; screen), not with the
          phone camera. Turning screen brightness up helps when the QR is shown on another phone.
        </p>
        <p>
          If it still fails, check your PayNow details in <Link href="/app/settings">Settings</Link>: the UEN or mobile number must be
          the one actually registered for PayNow with your bank. A typo means the bank cannot find the payee.
        </p>
        <p>
          Your customer can always pay by hand instead: the quote page has a Copy button for your PayNow number or UEN, the exact
          amount and the reference (the invoice number), so you can match the payment in your bank app.
        </p>
      </>
    ),
  },
  {
    q: "My customer is paying on the same phone and cannot scan the QR from the gallery",
    a: (
      <>
        <p>
          On the quote page your customer can tap <strong>Save QR code</strong> to put the QR in their photos. Most bank apps have
          &quot;Scan from gallery&quot; or &quot;Upload QR&quot; on the PayNow scan screen, which reads the saved picture.
        </p>
        <p>
          If their bank app has no such option, they can use the Copy buttons for the number, the amount and the reference, and pay
          by PayNow by hand. Ask them to enter the reference, so you can match the payment.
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
            If your customer tapped <strong>I&apos;ve paid</strong>, the job is under <strong>Needs you</strong> on Home, often with
            their payment screenshot. Check your bank app, then tap <strong>I got it, lock the slot</strong> (or{" "}
            <strong>Not received</strong>).
          </li>
          <li>
            If they paid without tapping it, open the job, tap the three dots and choose{" "}
            <strong>Paid another way? Lock the slot</strong>.
          </li>
          <li>
            For the balance after the job, tap <strong>Paid in full</strong> once the money is in your account.
          </li>
        </ul>
        <p>Always check your own bank app first. A customer&apos;s tap or screenshot is only a message, not proof of payment.</p>
      </>
    ),
  },
  {
    q: "My customer did not pay the deposit in time",
    a: (
      <p>
        A quote holds its slot for 24 hours. After that the slot shows as open again on your board, and the quote shows under{" "}
        <strong>Needs you</strong> with <strong>Send a reminder</strong>. If nobody else has taken the time, your customer can still pay. If they
        cannot make the time, they can tap <strong>Can&apos;t make it? Pick another time</strong> on their quote page and choose an
        open slot from your board.
      </p>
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
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 py-2">
        <Logo />
        <Link href="/app" className="btn btn-ghost">
          My jobs
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-5 pt-4 pb-16">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em]">Help and support</h1>
          <p className="text-base text-sub">
            Most answers are below. If you are stuck, contact us and a real person will reply, usually within one working day.
          </p>
        </div>

        <section className="flex flex-col gap-3" aria-labelledby="contact-title">
          <h2 id="contact-title" className="text-section font-bold">
            Contact us
          </h2>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="btn btn-tonal w-full sm:w-auto sm:self-start">
            <Mail size={20} aria-hidden /> {SUPPORT_EMAIL}
          </a>
          {wa ? (
            <a
              href={waLink(wa, `Hi ${BRAND_NAME}, I need help with: `)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-tonal w-full sm:w-auto sm:self-start"
            >
              <MessageCircle size={20} aria-hidden /> WhatsApp {formatSgPhoneDisplay(wa)}
            </a>
          ) : (
            <p className="text-secondary text-sub">WhatsApp support is coming soon. For now, please email us.</p>
          )}
          <p className="text-secondary text-sub">
            Homeowners: questions about a quote, a job or a payment should go to the business that sent you the quote. {BRAND_SHORT}{" "}
            never receives or holds your payment.
          </p>
        </section>

        <section aria-labelledby="faq-title">
          <h2 id="faq-title" className="text-section font-bold">
            Common questions
          </h2>
          <div className="mt-2 border-t border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group border-b border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 text-base font-bold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <ChevronDown size={20} className="shrink-0 text-sub transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className={`${proseClass} pb-5 text-base`}>{f.a}</div>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
