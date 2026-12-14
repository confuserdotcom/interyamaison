import type { ReactNode } from "react";
import { cn } from "@/lib/admin/cn";
import { cardLook } from "./looks";

/**
 * One subject of a settings page or a long form: a card with a title, an optional hint, then the
 * fields. Shop settings, the atelier's facts, billing and every settings tab use it, so a person
 * reads them all the same way.
 */
export function FormSection({
  title,
  hint,
  action,
  children,
  className,
  lang,
  ...rest
}: {
  title: ReactNode;
  hint?: ReactNode;
  /** one quiet control on the title's line (a "Test" or "Add" button) */
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
  lang?: string;
} & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <section className={cn(cardLook, className)} lang={lang} {...rest}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title}</h2>
          {hint && <div className="text-sm text-[var(--color-text-secondary)]">{hint}</div>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The save button of a long form, pinned to the bottom of the screen (above the phone's tab bar)
 * so it is never scrolled away; the form's answer sits next to it, where the person is looking.
 */
export function SaveBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-[calc(var(--adm-tabbar-h,0px)+env(safe-area-inset-bottom))] z-10 -mx-1 flex flex-col gap-2 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] px-1 py-3 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      aria-live="polite"
      data-savebar
    >
      {children}
    </div>
  );
}
