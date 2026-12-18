# SlotLock SG: launch readiness

What must be true before cold outreach to contractors, and what can wait until after launch. Phase 8 adds
what was tested, the numbers and the remaining risks.

## Before cold outreach

- [ ] Review Terms and Privacy against PDPA and the real data flows, then remove the template notice.
  (The notice is in `components/ui/legal-page.tsx`. The legal text itself has not been changed since 15 December 2026.
  It still uses old app wording, for example "I have PayNow'd" and the statuses "Slot Locked" and "Completed"; update
  those in the same review. Phase 9 will also add the hashed-identifier paragraph to the Privacy page.)

- [ ] Set Supabase *Auth > SMTP Settings* to Resend (README, Setup > Supabase, step 5). Supabase's built-in
  sender only delivers to the project team, so without this, contractors never get their sign-in link.
- [ ] Paste the two branded templates from `supabase/email-templates/` into Supabase (Magic Link and Confirm
  signup, with the subjects in README step 5), then sign in once with a fresh address to check the link.
- [ ] In Stripe, decide whether Stripe also emails customers about failed payment retries (Settings >
  Billing > Subscriptions and emails). SlotLock emails once, on the first failed attempt.

## Can wait until after launch

- Contractor emails in Chinese, Malay and Tamil (the app language is already saved per contractor).
