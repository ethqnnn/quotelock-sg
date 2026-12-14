import { BadgeCheck, CalendarCheck, Check, MessageCircle, QrCode, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { SignupLink } from "@/components/landing/signup-link";
import { Logo } from "@/components/ui/logo";

const BENEFITS = [
  {
    icon: CalendarCheck,
    title: "Lock slots with a deposit",
    text: "The homeowner pays a small PayNow deposit straight to your account. Customers who pay a deposit turn up.",
  },
  {
    icon: MessageCircle,
    title: "Chase ghosted quotes in one tap",
    text: "Quotes with no reply after 24 hours turn amber, then red, with a polite WhatsApp follow-up ready to send.",
  },
  {
    icon: Wallet,
    title: "Chase unpaid balances and get paid",
    text: "After the job, the PayNow QR switches to the exact amount left. Once paid, they get a warranty card.",
  },
];

const STEPS = [
  { title: "Quote in 10 seconds", text: "Tap the service, pick a slot, enter the price. WhatsApp opens with the message ready." },
  { title: "Customer pays the deposit", text: "They scan the PayNow QR in their banking app and tap “I Have PayNow'd”." },
  { title: "You confirm, slot locked", text: "Check your bank app, tap Received. Ghosted quotes and balances get one-tap chases." },
];

const FAQ = [
  {
    q: "How do deposits work?",
    a: "Each quote link shows a PayNow QR for the deposit, with the amount filled in and locked. The homeowner scans it with any Singapore banking app and the money goes straight into your business account. You check your bank app and tap “Received” to lock the slot. No deposit? Set it to S$0 and the customer just taps “Accept Quote”.",
  },
  {
    q: "Do you ever touch my money?",
    a: "Never. Payments go from the homeowner's bank directly to your PayNow (UEN or mobile). We do not hold, process or take a cut of any job payment. The only thing we charge is the subscription.",
  },
  {
    q: "Do I need the WhatsApp Business API?",
    a: "No. QuoteLock opens your normal WhatsApp or WhatsApp Business app with the message filled in. You press send. No API, no extra fees, no new number.",
  },
  {
    q: "What happens after the 10 free jobs?",
    a: "Your jobs and customer pages keep working. To send new quotes, upgrade to S$39/month or S$390/year. Cancel any time from Settings.",
  },
  {
    q: "Does my customer need to download anything?",
    a: "No. They open a normal web link on their phone. No app, no login.",
  },
];

export default function LandingPage() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-2">
        <Logo />
        <nav className="flex items-center gap-1">
          <Link href="/try" className="btn btn-ghost px-3">
            Demo
          </Link>
          <Link href="/login" className="btn btn-ghost px-3">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-12">
        <section className="py-10 text-center">
          <p className="text-sm font-semibold text-brand-700">For Singapore aircon and home-service contractors</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Stop losing jobs to customers who ghost after your quote</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-slate-600">
            Send a quote on WhatsApp in 10 seconds. The homeowner pays a PayNow deposit straight to you to lock the slot. Chase the
            ones who go quiet in one tap.
          </p>
          <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2">
            <SignupLink className="btn btn-primary w-full text-base">Start free: 10 jobs on us</SignupLink>
            <Link href="/try" className="btn btn-outline w-full text-base">
              Try the demo, no signup
            </Link>
          </div>
          <p className="mt-2 text-sm text-slate-500">No credit card. Set up in 30 seconds.</p>
        </section>

        <section aria-labelledby="benefits-title">
          <h2 id="benefits-title" className="sr-only">
            Benefits
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="card">
                <Icon className="text-brand-600" size={24} aria-hidden />
                <h3 className="mt-2 font-bold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12" aria-labelledby="demo-title">
          <h2 id="demo-title" className="text-center text-2xl font-bold">
            See it in 60 seconds
          </h2>
          <div className="mt-6 grid items-center gap-6 sm:grid-cols-2">
            {/* Static preview of the customer page: plain HTML, no images, so it costs nothing on slow phones. */}
            <div className="mx-auto w-full max-w-[280px] rounded-[2rem] border-8 border-slate-900 bg-white p-4 shadow-lg" aria-hidden>
              <p className="text-xs text-slate-500">Quote from</p>
              <p className="font-bold">Apex Aircon Servicing</p>
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                <ShieldCheck size={14} /> UEN 202234567K
              </p>
              <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                <p className="flex justify-between">
                  <span className="text-slate-600">Chemical Wash</span> <span>S$180.00</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-slate-600">Slot</span> <span>Sat 10am-12pm</span>
                </p>
                <p className="flex justify-between font-bold">
                  <span>Deposit</span> <span>S$30.00</span>
                </p>
              </div>
              <div className="mx-auto mt-3 grid h-28 w-28 place-items-center rounded-xl border-4 border-[#7c1a78] text-[#7c1a78]">
                <QrCode size={64} />
              </div>
              <p className="mt-3 rounded-xl bg-pay-500 py-2.5 text-center text-sm font-semibold text-white">I Have PayNow&apos;d</p>
            </div>
            <div>
              <ol className="space-y-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 font-bold text-white">{i + 1}</span>
                    <div>
                      <p className="font-semibold">{s.title}</p>
                      <p className="text-sm text-slate-600">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Link href="/try" className="btn btn-primary mt-6 w-full">
                Open the live demo
              </Link>
              <p className="mt-2 text-center text-xs text-slate-500">Runs on your phone with sample jobs. Nothing is sent to anyone.</p>
            </div>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="pricing-title">
          <h2 id="pricing-title" className="text-center text-2xl font-bold">
            Simple pricing
          </h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="card">
              <h3 className="font-bold">Free</h3>
              <p className="mt-1 text-3xl font-bold">S$0</p>
              <p className="text-sm text-slate-600">Your first 10 jobs. No card needed.</p>
            </div>
            <div className="card border-brand-600">
              <h3 className="font-bold">Monthly</h3>
              <p className="mt-1 text-3xl font-bold">
                S$39<span className="text-base font-medium text-slate-500">/month</span>
              </p>
              <p className="text-sm text-slate-600">Unlimited quotes and jobs. Cancel any time.</p>
            </div>
            <div className="card">
              <h3 className="font-bold">
                Annual <span className="ml-1 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">2 months free</span>
              </h3>
              <p className="mt-1 text-3xl font-bold">
                S$390<span className="text-base font-medium text-slate-500">/year</span>
              </p>
              <p className="text-sm text-slate-600">Same features, paid yearly.</p>
            </div>
          </div>
          <ul className="mx-auto mt-4 grid max-w-xl gap-2 text-sm sm:grid-cols-2">
            {["PayNow deposit QR on every quote", "One-tap WhatsApp chasing", "Invoices and warranty cards", "Google review button"].map((f) => (
              <li key={f} className="flex gap-2">
                <Check size={18} className="shrink-0 text-pay-600" aria-hidden /> {f}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12" aria-labelledby="faq-title">
          <h2 id="faq-title" className="text-center text-2xl font-bold">
            Questions
          </h2>
          <div className="mt-6 space-y-2">
            {FAQ.map((f) => (
              <details key={f.q} className="card">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{f.q}</summary>
                <p className="mt-2 text-slate-700">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-12 rounded-2xl bg-brand-900 p-6 text-center text-white">
          <BadgeCheck className="mx-auto" size={32} aria-hidden />
          <h2 className="mt-2 text-2xl font-bold">Your next quote could lock its own slot</h2>
          <p className="mt-2 text-brand-100">10 free jobs. We never touch your money.</p>
          <SignupLink className="btn mt-4 w-full max-w-xs bg-white text-base text-brand-900 hover:bg-brand-50">Start free</SignupLink>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-3xl justify-center gap-2 px-4 pb-6 text-sm text-slate-500">
        <Link href="/terms" className="inline-flex min-h-11 items-center px-2 hover:underline">
          Terms
        </Link>
        <Link href="/privacy" className="inline-flex min-h-11 items-center px-2 hover:underline">
          Privacy
        </Link>
      </footer>
    </>
  );
}
