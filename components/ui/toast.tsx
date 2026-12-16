"use client";

import { useEffect } from "react";

export interface ToastData {
  message: string;
  /** Optional action, e.g. "Undo" or "Open WhatsApp". */
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Dark bar above the bottom bar or tab bar, with an optional action in light teal. Disappears after a
 * few seconds (longer when it has an action). Irreversible actions get no Undo.
 */
export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onClose, toast.actionLabel ? 8000 : 4500);
    return () => window.clearTimeout(t);
  }, [toast, onClose]);

  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-[calc(7rem+env(safe-area-inset-bottom))] z-40 flex justify-center lg:inset-x-auto lg:right-8 lg:bottom-8"
      role="status"
      aria-live="polite"
    >
      {toast && (
        <div className="animate-rise pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-[14px] bg-ink py-1.5 pr-1.5 pl-4 text-base text-white shadow-raised">
          <p className="min-w-0 py-2.5">{toast.message}</p>
          {toast.actionLabel && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                onClose();
              }}
              className="min-h-11 shrink-0 rounded-[10px] bg-white/14 px-3.5 font-bold text-toast-action hover:bg-white/20"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
