# SlotLock SG redesign brief

Owner's verdict on the current build: the design is bad, the first-run setup is annoying, the icon is a plain default. Fix all of it. Quality bar: a Singapore aircon uncle with one hand on a ladder must be able to send a quote in under 60 seconds, and the product must look like something worth S$29 to S$39 a month.

## What competitors do (researched Dec 2026)
- FieldCamp (Singapore): AI dispatcher, WhatsApp booking, quarterly aircon contracts, GST and InvoiceNow, PSG grant angle. A heavy all-in-one suite.
- HomejourneyOS (Singapore): PayNow collection, chasing overdue invoices, GST invoices. Also a suite.
- Jobber, Housecall Pro, Tradify, ServiceM8 (global): customer portal where the client approves a quote and pays a deposit, automatic quote follow-ups, optional add-ons inside a quote. Priced from about US$49 up to US$149+ a month, and built as full field-service suites with dispatch, routing and apps.

## Our position (design for this)
We are NOT a suite. We do one job brilliantly: quote on WhatsApp, customer pays a PayNow deposit to LOCK the slot, we chase ghosted quotes and unpaid balances, invoice, and hand over a 90 day warranty card. Edge = speed (first quote in 60 seconds), zero training, no app install for the customer, deposit that kills no-shows, price a fraction of the suites, and the warranty card as a trust and referral tool. Do not claim features we do not have. Do not claim to be the first to offer PayNow.

## Users
Singapore home-service owner-operators (aircon first, 1 to 5 technicians). Everything runs on WhatsApp. Phone in one hand, often on a job site, bright sunlight, low patience.

## Design principles
1. Mobile first. Design at 360px wide first, then scale up. Thumb-zone actions at the bottom. Touch targets at least 48px.
2. One primary action per screen, in a bold colour. Everything else is quiet.
3. Plain words, no jargon. Short labels. Friendly, confident, slightly local tone (never slang that could offend).
4. Fewest taps wins. Remember the last used values. Preset aircon services (General service, Chemical wash, Chemical overhaul, Gas top-up, Installation, Troubleshooting) with editable default prices per contractor.
5. Every empty state teaches the next step with one button.
6. Trust signals on every customer-facing page: contractor business name, verified UEN badge only when really verified, warranty, secure payment wording.
7. Fast: skeletons not spinners, no layout shift, optimistic UI.
8. Accessible: AA contrast, visible focus, works at 200% text size.

## Visual direction
- Calm, modern, premium-but-friendly. Not corporate blue, not a generic template.
- Palette: deep ink (#0B1B33) for text and headers, warm off-white (#F7F5F0) backgrounds, one vivid accent for the primary action (a confident teal or emerald, around #0FB5A0; pick the exact shade and check contrast), amber for "waiting", green for "locked / paid", soft red for "overdue".
- Type: a characterful heading font (Plus Jakarta Sans or similar via next/font) with Inter for body. Tabular numbers for money.
- Shapes: 16px radius cards, soft layered shadows, generous spacing, one consistent icon set (Lucide).
- Motion: subtle and quick (150 to 250ms). A satisfying "slot locked" moment (check animation) when a deposit is confirmed.
- Create a design tokens file (colours, radii, spacing, type scale) and use it everywhere. No one-off hex codes in components.

## Work to do, in phases. Commit after each phase.

### Phase 1: Brand and icon
- Replace the default Next.js and plain-lock icons everywhere: app/icon.svg, apple-icon, favicon.ico, opengraph-image, PWA manifest icons (192, 512, maskable).
- Do NOT use a padlock. Ideas: a rounded tile with a chat bubble containing a time-slot block and a tick; or an "S" made from two stacked slot bars. Make 3 distinct options as SVGs on a temporary page /brand-preview (light and dark backgrounds, at 16px, 32px, 180px). Stop and ask me which to keep before finalising. Then delete /brand-preview.
- Wordmark: "SlotLock" with a quiet "SG". One reusable Logo component.
- Page titles and meta descriptions for every public page. Social share image.

### Phase 2: First run and onboarding (big complaint)
Problem: after first login the owner is forced through a company-setup flow. Fix:
- No mandatory onboarding wall. After sign-in, land on "Create your first quote" immediately.
- Sign-in stays one field: email, then the emailed link. Nothing else.
- Collect business details only when needed and only the minimum: business or trading name, and PayNow number or UEN, in ONE short sheet shown the first time they press Send on a quote (the QR cannot be made without a PayNow proxy). Everything else (logo, UEN verification, GST toggle, default prices, deposit percent) lives in Settings with sensible defaults and is optional.
- Sensible defaults: deposit 30 percent, no GST, 90 day warranty.
- Keep the /try demo sandbox working and make it a one-tap "Try it without signing up" on the landing page.
- ADMIN_EMAIL access to /admin/prospects stays, but admin must feel like a normal user in the app (no special setup).

### Phase 3: App UI
- New app shell: bottom tab bar on mobile (Quotes, New, Money, Settings), sidebar on desktop.
- Quote creation: ONE screen. Customer name, customer mobile, service (preset chips), unit count, price, deposit, available slots. Big "Send on WhatsApp" button. Live preview of what the customer will see.
- Quote list with clear status chips and a "Chase" button that opens a pre-filled WhatsApp message. Group by: Needs action, Waiting, Locked, Done.
- A simple "Money" view: deposits received, balances due, overdue.
- Polish every state: loading, empty, error, success.

### Phase 4: Customer-facing pages (most important screen in the product)
- The quote page the homeowner sees: contractor name and (if verified) UEN badge, clear price breakdown, chosen slot, big "Pay deposit to lock your slot" button, PayNow QR with copy-able number, plain steps ("1 Open your bank app 2 Scan 3 Tap I have paid"), reassurance text, warranty promise.
- Payment confirmed state with the "slot locked" animation and an "Add to calendar" link.
- Invoice: clean printable layout (Invoice vs Tax Invoice logic unchanged), contractor branding in the header, small SlotLock footer.
- Warranty card: beautiful, shareable image-style card.

### Phase 5: Landing page
- Hero that sells the one job: headline about getting the deposit and locking the slot, subhead about doing it on WhatsApp in 60 seconds, primary button "Send your first quote free" plus "Try the demo".
- Show the product with a CSS-built phone mockup of the WhatsApp quote, the customer page, and the "Slot locked" state. Do not use stock photos of people. If a photo is wanted later, leave a clearly marked slot in /public/images.
- Sections: the problem (ghosted quotes, no-shows, chasing balances), how it works in 3 steps, features, price (10 free jobs, then S$39 a month, founder S$29), FAQ, final call to action. Footer with Support, Terms, Privacy.
- Honest comparison line versus heavy field-service suites: simple, fast, a fraction of the price. No false claims.

### Phase 6: Emails
- Rebuild every email as a polished, branded template: use React Email (or table-based HTML with inline CSS), 600px max width, dark-mode safe, mobile friendly, preview text set, plain-text fallback, logo header, one clear button, support footer.
- Cover every email the app sends: customer paid, daily 9am digest, payment failed, welcome (short), and anything else that exists. Give each a tasteful layout and good copy.
- Supabase auth emails: write branded HTML for Magic Link and Confirm (and Change Email if used) into supabase/email-templates/*.html, and tell me exactly which Supabase template each goes into so I can paste them. Use {{ .ConfirmationURL }} placeholders.
- Add a dev-only route or script to preview all emails in the browser.

### Phase 7: Security hardening (assume a hostile internet)
Do a real security review of the whole app, fix what you find, and add automated tests so it stays fixed. Report findings honestly, including anything you could not fix.
- Authorisation: every API route and server action must check who is calling. Write tests that sign in as contractor A and try to read, edit, delete and pay-confirm contractor B's quotes, invoices, profile, analytics and prospects. All must fail. Re-verify every Row Level Security policy, including the anonymous role.
- Customer links: quote, invoice and warranty links must use long unguessable tokens, must not allow enumeration, must not leak the owner id, email, or other customers, and the payment-tap endpoint must be rate limited and idempotent.
- Input safety: validate every input on the server with a schema (zod or similar): lengths, types, number ranges, phone format, money amounts (no negatives, no overflow, no floating-point errors, use integer cents). Escape or sanitise anything shown in HTML, PDFs, emails and WhatsApp prefilled text. Check for XSS, injection, open redirects and SSRF (for example in the UEN lookup).
- Abuse protection: rate limit login-link requests, quote creation, customer actions and the demo sandbox, per IP and per account. Serverless functions have no shared memory, so use a store that works across instances. If that needs a new service or account (for example Upstash Redis through the Vercel Marketplace), tell me what to create rather than adding a half measure.
- Headers and transport: strict security headers (CSP, HSTS, X-Content-Type-Options, X-Frame-Options or frame-ancestors, Referrer-Policy, Permissions-Policy). Cookies Secure, HttpOnly, SameSite. CSRF protection on state-changing routes.
- Secrets: confirm the service role key and every other secret exist only on the server, never in the client bundle (search the built output to prove it). No secrets or personal data in logs or error messages. Errors shown to users must not reveal stack traces.
- Webhooks and cron: Stripe webhook verifies the signature and ignores events it has already processed (idempotency by event id). The cron route requires the secret.
- Account deletion and data export must be safe and complete (PDPA).
- Dependencies: run npm audit, fix what can be fixed safely, list what cannot.
- Uploads (logo, if any): check type, size and content, serve safely.

### Phase 8: Reliability, speed and scale
Goal: hundreds of contractors and tens of thousands of quotes with no slowdowns, wrong numbers or double sends.
- Database: add indexes for every foreign key and every column used in a filter or sort (owner id, status, created at, token). Find and fix N+1 queries. Paginate every list. Use transactions or atomic updates where money status changes so two taps cannot double-confirm. Make all payment and status endpoints idempotent.
- Email: respect Resend limits (rate limit of requests per second per team, and the free plan cap of 100 emails per day). Send the daily digest in paced batches with retries and a record of what was sent, never all at once. Make email failures never break the main action. Keep an in-app notice and a log when emails fail. Make the code easy to run on a paid plan.
- Performance: mobile Lighthouse at least 90 for performance, accessibility and best practices on the landing page, customer quote page and dashboard. Server components and caching where safe, optimised images and fonts, small bundles, no layout shift.
- Load test: write a script (autocannon or k6) that seeds a clearly prefixed set of fake contractors and quotes (for example 300 contractors with 100 quotes each), hammers the main read and write paths with realistic concurrency, measures p50 and p95 latency and error rate, then deletes everything it created. Never touch real data. Show me the numbers.
- Capacity: estimate database row sizes and tell me how many contractors and quotes fit inside the Supabase free plan limits, and what happens when we go over.
- Failure behaviour: friendly error pages, timeouts, no endless spinners, safe retries, and a status page or health route for uptime monitoring.
- Write docs/LAUNCH-READINESS.md: what you tested, what you fixed, the numbers, what is still risky, and what I must do outside the code (plans to upgrade, services to create). Be blunt, no sugar coating.

## Rules for you (Claude Code)
- Do not touch .env.local or print any secret. Do not change the PayNow CRC logic, auth security, RLS or billing logic. No new database migration without telling me first and explaining why.
- Keep typecheck, lint, all tests and the build passing at every commit. Add tests where logic changes (phone numbers, onboarding gating).
- Self-review visually: run the app and use Playwright (install if needed) to screenshot key screens at 360px, 390px and 1280px, look at them, and iterate until they look genuinely good. Fix overflow, cramped spacing, low contrast.
- Work phase by phase. After each phase, commit and give me a short summary plus what to look at. After Phase 1, stop and wait for my icon choice. Push to GitHub only when I say.
- Phone numbers stay Singapore only for now. Do NOT build Malaysian (+60) support yet.
- If something here conflicts with the existing code, tell me before choosing.
