"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Bottom sheet on phones (22px top corners, grabber), a centred dialog from sm up. Built on the native
 * modal <dialog>, so focus is trapped, Escape closes it and the page behind is inert. Tapping the
 * dimmed backdrop also closes it. Render it only while open.
 */
export function Sheet({
  title,
  onClose,
  children,
  closeOnBackdrop = true,
}: {
  title: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  closeOnBackdrop?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        if (closeOnBackdrop && e.target === ref.current) ref.current?.close();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-sheet bg-surface p-0 text-ink backdrop:bg-[rgba(23,35,33,0.45)] sm:m-auto sm:max-w-md sm:rounded-sheet"
    >
      <div className="flex flex-col gap-4 px-5 pt-2.5 pb-[calc(28px+env(safe-area-inset-bottom))] sm:pt-5 sm:pb-6">
        <span aria-hidden className="h-[5px] w-10 self-center rounded-full bg-line sm:hidden" />
        <h2 id={titleId} className="mt-1 text-lg font-bold">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
