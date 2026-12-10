import { cn } from "@/lib/admin/cn";

/**
 * Class strings for a button, a link that looks like a button, and a text field, for pages that
 * use plain elements (a server-rendered <Link>, a native <input> in a server action form) rather
 * than a kit component. Stock, promotions and the shop pages each had a copy (CON-75).
 *
 * 44 px high on phone, 36 px from md up (house rule: touch targets of 44 px or more on phone).
 */
const button =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-element)] border px-4 text-sm font-medium whitespace-nowrap no-underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";

/**
 * The page's one main action. The `!` on the text colour: admin.css's unlayered
 * `.adm a { color: inherit }` beats every utility, so a primary <Link> showed ink on ink in the
 * neutral theme (CON-104). Drop the `!` when CON-76 deletes admin.css.
 */
export const primaryLook = cn(button, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)]! hover:opacity-90");

/** every other action: outlined, the text colour of the page */
export const quietLook = cn(button, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)]! hover:bg-[var(--color-overlay-hover)]");

/** a text, number or e-mail input; 16 px text on phone so iOS does not zoom in */
export const fieldLook =
  "min-h-11 w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] md:min-h-9 md:text-sm";

/** a section of a long form or settings page */
export const cardLook = "flex flex-col gap-4 rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-4";
