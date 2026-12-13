import { CalendarCheck, MessageCircle, Wallet } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";

const BENEFITS = [
  { icon: CalendarCheck, title: "Lock slots with a deposit", text: "Homeowners pay a PayNow deposit straight to you. No more no-shows." },
  { icon: MessageCircle, title: "Chase ghosted quotes in one tap", text: "Quotes with no reply after 24 hours turn amber, with a ready WhatsApp nudge." },
  { icon: Wallet, title: "Get paid the balance", text: "Unpaid balances are tracked and the PayNow QR shows the exact amount left." },
];

export default function LandingPage() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 py-2">
        <Logo />
        <Link href="/login" className="btn btn-ghost">
          Sign in
        </Link>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-12">
        <section className="py-10 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Stop losing aircon jobs to ghosting</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-slate-600">
            Send a quote on WhatsApp in 10 seconds. The homeowner pays a PayNow deposit to lock the slot. You get paid, they get a
            warranty card.
          </p>
          <Link href="/login" className="btn btn-primary mt-6 w-full max-w-xs text-base">
            Start free: 10 jobs on us
          </Link>
          <p className="mt-2 text-sm text-slate-500">Then S$39/month. No credit card to start.</p>
        </section>
        <section className="grid gap-3 sm:grid-cols-3">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card">
              <Icon className="text-brand-600" size={24} aria-hidden />
              <h2 className="mt-2 font-bold">{title}</h2>
              <p className="mt-1 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </section>
        <p className="mt-8 text-center text-sm text-slate-500">
          We never touch your money. Deposits go straight from the homeowner to your PayNow.
        </p>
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
