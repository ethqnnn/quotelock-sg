"use client";

import { useState } from "react";
import { useI18n } from "@/components/i18n/provider";
import { heroMessage, miniBoard, type HeroStep } from "@/lib/landing";
import { BoardCell } from "./board-cell";

/**
 * The landing page's hero: Mrs Tan's quote on WhatsApp, her slot on a small board, and one button
 * that walks through held, says paid and locked. No network calls. With reduced motion the cell
 * changes at once (the fade is motion-safe only).
 */
export function HeroDemo() {
  const { lang, t } = useI18n();
  const l = t.landing;
  const [step, setStep] = useState<HeroStep>(0);
  const msg = heroMessage(lang);
  const board = miniBoard(lang, step);
  const words = { locked: t.board.lockedWord, held: t.board.heldWord, claim: l.cClaim, open: t.board.openSlot };
  const status = [l.s0, l.s1, l.s2][step];
  // The middle step uses the app's own button name, so the demo teaches the real button.
  const next = [l.b0, t.item.lockSlot, l.b2][step];

  return (
    <figure aria-label={l.demoLabel} className="m-0 flex min-w-0 flex-col gap-4 rounded-panel bg-mist p-[18px]">
      <div className="overflow-hidden rounded-btn bg-chat">
        <div className="flex items-center gap-2.5 border-b border-line bg-surface px-3.5 py-2.5">
          <span aria-hidden="true" className="flex size-[34px] items-center justify-center rounded-full bg-tint font-bold text-pine">
            T
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-bold">Mrs Tan</span>
            <span className="text-caption text-sub">WhatsApp</span>
          </span>
        </div>
        <div className="flex justify-end p-3.5">
          <p className="m-0 max-w-[92%] rounded-[12px_4px_12px_12px] bg-bubble px-3 pt-2.5 pb-1.5 text-secondary leading-[1.45]">
            <span className="whitespace-pre-line">{msg.text}</span>
            <br />
            <span className="text-pine underline">{msg.link}</span>
            <span className="mt-0.5 block text-right text-xs text-sub">2:14 pm</span>
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <span className="text-secondary font-bold">{l.vWeek}</span>
        <div className="grid grid-cols-[74px_repeat(3,minmax(0,1fr))] gap-[5px] text-caption">
          <span />
          {board.days.map((d) => (
            <span key={d.num} className="px-0.5 font-bold">
              {d.day} {d.num}
            </span>
          ))}
          {board.rows.map((r) => (
            <div key={r.range} className="contents">
              <span className="flex items-center text-sub">{r.range}</span>
              {r.cells.map((c, i) => (
                <BoardCell key={i} cell={c} words={words} />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-btn bg-surface p-3.5">
        <p role="status" aria-live="polite" className={`m-0 text-base leading-snug font-bold ${step === 2 ? "text-pine" : "text-amber-ink"}`}>
          {status}
        </p>
        <button type="button" className="btn btn-tonal" onClick={() => setStep(((step + 1) % 3) as HeroStep)}>
          {next}
        </button>
      </div>
      <figcaption className="text-small text-sub">{l.vHint}</figcaption>
    </figure>
  );
}
