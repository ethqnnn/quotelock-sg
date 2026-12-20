"use client";

import { useEffect, useState } from "react";
import type { Quote } from "@/lib/types";

/** Keeps a list of quotes in sync after actions, and the clock fresh while the screen stays open. */
export function useLiveQuotes(initialQuotes: Quote[], initialNowMs: number) {
  const [quotes, setQuotes] = useState<Quote[]>(initialQuotes);
  const [nowMs, setNowMs] = useState(initialNowMs);

  // The server-rendered list is the source of truth after navigation or revalidation.
  const [prevInitial, setPrevInitial] = useState(initialQuotes);
  if (prevInitial !== initialQuotes) {
    setPrevInitial(initialQuotes);
    setQuotes(initialQuotes);
  }

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  function upsert(q: Quote) {
    setQuotes((prev) => {
      const i = prev.findIndex((x) => x.id === q.id);
      if (i === -1) return [q, ...prev];
      const next = prev.slice();
      next[i] = q;
      return next;
    });
  }
  /** Adds jobs loaded later ("Show older jobs"), keeping any newer copy already in the list. */
  function addMany(more: Quote[]) {
    setQuotes((prev) => {
      const have = new Set(prev.map((q) => q.id));
      return [...prev, ...more.filter((q) => !have.has(q.id))];
    });
  }
  return { quotes, nowMs, upsert, addMany };
}
