import type { ReactNode } from "react";

/**
 * The page's primary action pinned to the bottom of a phone screen, above the tab bar,
 * so the next step is always one thumb away (principle 6). Hidden from `sm` up, where
 * PageHeader shows the same button. Pages add bottom padding equal to its height (pb-20).
 */
export function StickyAction({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-action
      className="fixed inset-x-0 bottom-[calc(var(--adm-tabbar-h,0px)+env(safe-area-inset-bottom))] z-10 flex gap-2 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] p-3 sm:hidden [&>*]:min-h-11 [&>*]:flex-1"
    >
      {children}
    </div>
  );
}
