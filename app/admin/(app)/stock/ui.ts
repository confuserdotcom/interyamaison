import { cn } from "@/lib/admin/cn";

// Button and field looks for the stock pages, the same as the promotions board's.
// When a third area needs them they move into components/admin/ui (one small kit PR).
const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-element)] border px-4 text-sm font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9";
// `!` on the text colour: admin.css's unlayered `.adm a { color: inherit }` beats any utility, so a
// primary link (Commander, Ajouter) would get ink on ink. Drop the `!` when CON-76 deletes admin.css.
export const primary = cn(btn, "border-transparent bg-[var(--color-accent)] text-[var(--color-on-accent)]! hover:opacity-90");
export const quiet = cn(btn, "border-[var(--color-border)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)]");
export const field =
  "min-h-11 w-full rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-base outline-none focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] md:min-h-9 md:text-sm";
