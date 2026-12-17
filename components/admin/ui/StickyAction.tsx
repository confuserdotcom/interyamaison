import type { ReactNode } from "react";

/**
 * The bar at the bottom of a phone screen on a record that is not a `RecordLayout` (the client
 * card): the next step and "…", always one thumb away (principle 6). It takes the tab bar's place
 * (CON-186, spec D13; see [data-sticky-action] in shared.css). Hidden from `md` up, where
 * PageHeader shows the same buttons.
 */
export function StickyAction({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-action
      className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden [&>:is(form,a,button)]:min-h-11 [&>:is(form,a,button)]:flex-1 [&>form>button]:w-full"
    >
      {children}
    </div>
  );
}
