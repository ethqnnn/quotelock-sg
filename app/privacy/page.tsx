import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { PRIVACY_EMAIL, LegalPage, SUPPORT_EMAIL } from "@/components/ui/legal-page";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = pageMeta({
  title: "Privacy Policy",
  description: "What personal data SlotLock SG collects, why, who we share it with and how to make a PDPA request.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what personal data {BRAND_NAME} collects, why, and your choices. We follow the Personal Data
        Protection Act 2012 of Singapore (PDPA).
      </p>

      <h2>1. Who is responsible for what</h2>
      <ul>
        <li>
          For <strong>contractors&apos; account data</strong> (your email, company details, billing), SlotLock is the organisation
          responsible.
        </li>
        <li>
          For <strong>homeowners&apos; data</strong> that a contractor enters (name, mobile number, job details), the contractor is the
          organisation responsible, and SlotLock processes it on the contractor&apos;s behalf, only to provide the service.
        </li>
      </ul>

      <h2>2. What we collect</h2>
      <ul>
        <li>Contractors: email address, company name, UEN, business WhatsApp number, PayNow ID, GST details, settings.</li>
        <li>Homeowners (entered by contractors): name, mobile number, service details, slot, prices and payment status.</li>
        <li>
          Basic technical data: IP address (used briefly to prevent abuse and rate limit), and simple usage events such as
          &quot;quote sent&quot;.
        </li>
        <li>
          Businesses we contact about SlotLock: publicly listed business details (company name, UEN, business phone, business
          email, public review page), whether our demo link was opened, and whether the business signed up. You can ask us to stop
          contacting you and to delete these details at any time.
        </li>
        <li>The demo at /try stores its sample jobs only in your own browser. Nothing you type in the demo is sent to us.</li>
        <li>We do not collect card details. Subscription payments are handled by Stripe.</li>
        <li>We do not collect or see homeowners&apos; bank details. PayNow transfers happen in the homeowner&apos;s own banking app.</li>
      </ul>

      <h2>3. Why we use it</h2>
      <ul>
        <li>To run the service: show quotes, invoices and warranty cards, and send sign-in and notification emails.</li>
        <li>To check a contractor&apos;s UEN against ACRA&apos;s public records (data.gov.sg) and show a verified badge.</li>
        <li>To bill contractor subscriptions, prevent abuse, and improve the product.</li>
      </ul>
      <p>We do not sell personal data and we do not use homeowners&apos; data for our own marketing.</p>

      <h2>4. Who we share it with</h2>
      <p>Only service providers we need to run SlotLock, under contract:</p>
      <ul>
        <li>Supabase (database and sign-in), Vercel (hosting), Resend (email), Stripe (subscription billing).</li>
        <li>Some of these providers may store data outside Singapore. We choose providers that protect data to a standard comparable to the PDPA.</li>
      </ul>
      <p>
        Quote pages are private links. Anyone with the link can see that quote, so contractors should only send it to the right
        customer. Quote pages are hidden from search engines.
      </p>

      <h2>5. How long we keep it</h2>
      <p>
        We keep data while the contractor&apos;s account is active. When a contractor deletes their account in Settings, the account,
        company details and all jobs (including homeowners&apos; names and numbers) are deleted immediately. Copies may remain in our
        providers&apos; automatic backups for up to 30 days until they are overwritten. We keep only records we must keep by law, such as subscription invoices held by Stripe,
        and anonymous usage counts that no longer identify anyone.
      </p>
      <p>
        To stop the 10 free jobs being claimed more than once, we keep a one-way coded version of your sign-up email, your PayNow
        number or UEN, and your business WhatsApp number, together with how many free jobs were used. The coded version can&apos;t be
        turned back into your details. We keep it after you delete your account, only for this purpose, and use it for nothing else.
      </p>
      <p>
        Questions about this, or a request about your coded details:{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
          {PRIVACY_EMAIL}
        </a>
        .
      </p>

      <h2>6. Security</h2>
      <p>
        Data is encrypted in transit, access is restricted so each contractor can only see their own records, and quote links use
        long random identifiers. No system is perfectly secure; we will notify affected users and the PDPC where the PDPA requires.
      </p>

      <h2>7. Your rights</h2>
      <ul>
        <li>
          Contractors can view, correct and export their data in Settings, and delete their account there (Settings &gt; Your data
          &gt; Delete my account).
        </li>
        <li>
          Homeowners who want to access or correct their data should contact the contractor who sent the quote. You can also email{" "}
          <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
            {PRIVACY_EMAIL}
          </a>{" "}
          and we will pass the request on.
        </li>
        <li>You can withdraw consent to optional emails (like the morning digest) in Settings at any time.</li>
      </ul>

      <h2>8. PDPA requests and our Data Protection Officer</h2>
      <p>
        To access or correct your personal data, ask us to delete it, withdraw consent, or ask any other question under the PDPA,
        email our Data Protection Officer at{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`} className="underline">
          {PRIVACY_EMAIL}
        </a>
        . Please say which business or email address the request is about. We aim to reply within 30 days.
      </p>
      <p>
        For anything else, such as help using the app, email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </LegalPage>
  );
}
