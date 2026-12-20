import { cn } from "@/lib/admin/cn";

/**
 * Class strings for a button, a link that looks like a button, and a text field, for pages that
 * use plain elements (a server-rendered <Link>, a native <input> in a server action form) rather
 * than a kit component. Stock, promotions and the shop pages each had a copy (CON-75).
 *
 * 44 px high on phone, 36 px from md up (house rule: touch targets of 44 px or more on phone).
 */
const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-element)] border px-4 text-sm font-medium whitespace-nowrap no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";

/** the page's one main action */
export const primaryLook = cn(button, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)] hover:opacity-90");

/** every other action: outlined, the text colour of the page */
export const quietLook = cn(button, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]");

/** a text, number or e-mail input; 16 px text on phone so iOS does not zoom in */
export const fieldLook =
  "min-h-11 w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9 md:text-sm";

/**
 * A filter chip: a <Link> that narrows a list, with `aria-current="page"` on the chosen one.
 * Stock, products and the inbox each had a copy; deliveries and production use it too (CON-73).
 */
export const chipLook = (on: boolean) =>
  cn(
    "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full border px-3 text-sm whitespace-nowrap no-underline transition-colors focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 md:min-h-9",
    on ? "border-[var(--color-border-emphasized)] bg-[var(--color-background-muted)] font-semibold" : "border-[var(--color-border)] hover:bg-[var(--color-overlay-hover)]",
  );

/** the row of chips: one line that scrolls sideways on phone, so many chips do not push the list below the fold */
export const chipRowLook = "flex w-full gap-2 max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap";

/** a section of a long form or settings page */
export const cardLook = "flex flex-col gap-4 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-4";

/** an action that removes or cuts something: outlined, in the error colour */
export const dangerLook = cn(button, "border-[var(--color-border)] bg-transparent text-[var(--color-text-error)] hover:border-[var(--color-border-error)] hover:bg-[var(--color-error-muted)]");

/** a text link, in a sentence or on its own */
export const linkLook =
  "cursor-pointer font-medium text-[var(--color-text-primary)] underline decoration-1 underline-offset-4 hover:decoration-2";

/** a tick box or radio with its words: the whole row is the tap target, 44 px on phone */
export const checkLook =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-element)] px-2 text-sm font-normal hover:bg-[var(--color-overlay-hover)] md:min-h-9 [&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-[var(--color-accent)]";

/** the name of a group of tick boxes */
export const legendLook = "pb-1 text-sm font-medium text-[var(--color-text-primary)]";

/** a secondary line under a title or a row: dates, counts, hints */
export const metaLook = "text-sm text-[var(--color-text-secondary)]";
