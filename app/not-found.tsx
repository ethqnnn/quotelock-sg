import type { Metadata } from "next";
import Link from "next/link";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({ title: "Page not found", description: "This page does not exist.", noindex: true });

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-slate-600">The link may be mistyped or out of date.</p>
      <Link href="/" className="btn btn-primary mt-6 w-full">
        Go to home page
      </Link>
    </main>
  );
}
