/**
 * The bar that holds a screen's main button. Phones: fixed to the bottom, white, 1px top line,
 * 12/20/26px padding plus the home-indicator area. Desktop (lg): sits in the flow under the content.
 * Pages using it add bottom padding (pb-44 or so) so nothing hides behind it.
 */
export function BottomBar({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`no-print fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-line bg-surface px-5 pt-3 pb-[calc(26px+env(safe-area-inset-bottom))] lg:static lg:z-auto lg:mt-8 lg:border-t lg:px-0 lg:pt-5 lg:pb-0 ${className}`}
    >
      {children}
    </div>
  );
}
