import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import { LegalPage, SUPPORT_EMAIL } from "@/components/ui/legal-page";
import { BRAND_NAME, BRAND_SHORT } from "@/lib/brand";

export const metadata: Metadata = pageMeta({
  title: "Terms of Service",
  description: "The SlotLock SG terms in plain English: we never hold your money, deposits and refunds, subscriptions, cancelling and your data.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms apply when you use {BRAND_NAME} (&quot;{BRAND_SHORT}&quot;, &quot;we&quot;, &quot;us&quot;). By creating an account you agree to them. If you
        do not agree, please do not use the service.
      </p>

      <h2>1. What SlotLock is</h2>
      <p>
        SlotLock is <strong>software only</strong>. It helps home-service contractors (&quot;you&quot;) create quotes, share them with
        homeowners on WhatsApp, show a PayNow QR code, and keep track of jobs, invoices and warranty cards.
      </p>

      <h2>2. We never hold or move your money</h2>
      <ul>
        <li>
          Deposits and balances are paid by the homeowner <strong>directly to your own PayNow account</strong>. They never pass
          through SlotLock.
        </li>
        <li>We are not a bank, payment service provider, escrow agent or collection agent, and we do not process customer payments.</li>
        <li>
          A homeowner tapping &quot;I have PayNow&apos;d&quot; is only a message. Always check your own bank account before confirming a payment
          in SlotLock.
        </li>
        <li>You are responsible for making sure your PayNow details in SlotLock are correct.</li>
      </ul>

      <h2>3. Your jobs and quotes are your responsibility</h2>
      <p>
        You are the service provider to your customers, not SlotLock. You are solely responsible for your quotes and prices, the
        work you carry out, warranties you offer, any GST you charge and declare, and invoices you issue. Quotes, invoices and
        warranty cards are generated from information you enter.
      </p>

      <h2>4. Deposits, refunds and disputes with your customers</h2>
      <ul>
        <li>
          <strong>We never hold the deposit.</strong> A deposit or balance paid by PayNow goes straight from the homeowner&apos;s bank
          to yours. SlotLock never receives, holds, releases or returns it, so we cannot refund, reverse, freeze or recover a payment.
        </li>
        <li>
          <strong>Refunds are between you and your customer.</strong> If a job is cancelled, rescheduled or disputed, any refund of a
          deposit or balance is agreed and paid by you, directly to your customer, under your own terms and the law. Cancelling a
          quote in SlotLock does not refund anything.
        </li>
        <li>
          <strong>Disputes.</strong> If a homeowner says they paid and you have not received it, or disagrees about the work or the
          amount, you and your customer must resolve it between yourselves (for example through your banks, the Small Claims
          Tribunals or the Consumers Association of Singapore). PayNow transfers generally cannot be reversed; a mistaken transfer
          is a matter for the sender&apos;s bank.
        </li>
        <li>
          SlotLock is not a party to your agreement with your customer, and does not act as a mediator, arbitrator, escrow agent or
          guarantor. A status in SlotLock (for example &quot;Slot Locked&quot; or &quot;Completed&quot;) only records what you or your customer
          tapped; it is not proof that money was or was not paid.
        </li>
        <li>
          If you need a copy of your records for a dispute, export them from Settings, or ask us at{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
            {SUPPORT_EMAIL}
          </a>{" "}
          while your account is still active.
        </li>
        <li>
          <strong>Homeowners:</strong> if you have a question or complaint about a quote, a job or a payment, please contact the
          business that sent you the quote. We cannot see or move your money.
        </li>
      </ul>

      <h2>5. Your account</h2>
      <ul>
        <li>You must be at least 18 and running a genuine business in Singapore.</li>
        <li>Keep access to your email secure; anyone with access to it can sign in to your account.</li>
        <li>
          Do not use SlotLock to send spam, to mislead homeowners, to impersonate another business, or for anything unlawful.
          You must have a genuine reason to message each customer you send a quote to.
        </li>
        <li>You must only enter a UEN that belongs to your business.</li>
      </ul>

      <h2>6. Subscription plans, cancellation and refunds</h2>
      <ul>
        <li>The first 10 jobs are free. After that, a paid plan is needed to create new quotes: S$39/month or S$390/year.</li>
        <li>
          Founder pricing (S$29/month) applies for as long as that subscription stays active without interruption. If you cancel,
          founder pricing cannot be restored.
        </li>
        <li>Subscriptions renew automatically and are billed in advance by our payment processor, Stripe.</li>
        <li>
          <strong>Cancellation:</strong> you can cancel any time in Settings &gt; Billing &gt; Manage billing, which opens Stripe&apos;s
          secure billing page. Your plan stays active until the end of the period you have paid for and then is not renewed. Your
          jobs and customer pages keep working on the free plan.
        </li>
        <li>
          <strong>Subscription refunds:</strong> subscription fees already paid are not refundable, including for unused time and
          when you delete your account, except where required by law or where we charged you in error. If you believe you were charged in error, email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
            {SUPPORT_EMAIL}
          </a>{" "}
          within 30 days and we will refund the amount charged in error to your original payment method.
        </li>
        <li>
          If a payment fails you keep full access for 7 days while you update your card. After that, creating new quotes is paused
          until payment succeeds. Existing jobs and customer pages keep working.
        </li>
        <li>We may change prices with at least 30 days&apos; notice by email. Changes apply from your next billing period.</li>
      </ul>

      <h2>7. Your data</h2>
      <p>
        You own the business and customer data you enter. You can export it any time from Settings, and delete your account there
        too. How we handle personal data is
        explained in our <Link href="/privacy" className="underline">Privacy Policy</Link>. You are responsible for having a lawful
        basis under the Personal Data Protection Act 2012 (PDPA) to give us your customers&apos; names and phone numbers.
      </p>

      <h2>8. Availability</h2>
      <p>
        We work hard to keep SlotLock running, but it is provided &quot;as is&quot; and we do not promise it will always be available or
        error-free. Always check PayNow QR details and amounts before sending them to customers.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the extent allowed by law, we are not liable for lost profits, lost jobs, payments between you and your customers, or
        indirect losses. Our total liability to you for any claim is limited to the subscription fees you paid us in the 12 months
        before the claim.
      </p>

      <h2>10. Ending your account</h2>
      <p>
        You can stop using SlotLock at any time. You can delete your account yourself in Settings &gt; Your data &gt; Delete my
        account: this cancels any subscription immediately (without a refund for the current period) and permanently deletes your
        account, company details and jobs, after which links you sent to customers stop working. We may suspend accounts that
        break these terms.
      </p>

      <h2>11. Law</h2>
      <p>These terms are governed by the laws of Singapore, and the Singapore courts have jurisdiction.</p>

      <h2>12. Contact</h2>
      <p>
        Questions:{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
          {SUPPORT_EMAIL}
        </a>
        . We are a small team and reply by email.
      </p>
    </LegalPage>
  );
}
