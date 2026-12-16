"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { ArrowLeft, LoaderCircle, MessageCircle, WifiOff } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { useKitLang } from "@/lib/admin/lang-context";
import { ActionMenu, type ActionMenuItem } from "./ActionMenu";
import { cardLook, primaryLook, quietLook } from "./looks";
import { type KitLang, kitText } from "./strings";
import { useOnline } from "./useOnline";

/** one button of a record's header: a link (`href`) or an action (`onSelect`) */
export type RecordAction = {
  /** verb + object: "Lancer la fabrication" */
  label: string;
  icon?: ReactNode;
  /** running: the button keeps its width and takes no second press */
  busy?: boolean;
  disabled?: boolean;
} & ({ href: string; onSelect?: never } | { onSelect: () => void; href?: never });

function ActionButton({ action, look, hook }: { action: RecordAction; look: string; hook: "primary" | "secondary" }) {
  const { label, icon, busy, disabled, href, onSelect } = action;
  // on a phone the buttons share the row, and a long label wraps instead of leaving the screen
  const cls = cn(look, "max-sm:flex-1 max-sm:whitespace-normal [&_svg]:size-4 [&_svg]:shrink-0");
  const off = disabled || busy;
  if (href !== undefined && !off) {
    return (
      <Link href={href} className={cls} data-record-action={hook}>
        {icon}
        {label}
      </Link>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      // not the native attribute while it runs: that would drop the keyboard focus
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      onClick={busy ? undefined : onSelect}
      className={cn(cls, busy && "relative cursor-progress")}
      data-record-action={hook}
    >
      <span className={cn("inline-flex items-center gap-1.5", busy && "opacity-0")}>
        {icon}
        {label}
      </span>
      {busy && (
        <span aria-hidden className="absolute inset-0 inline-flex items-center justify-center">
          <LoaderCircle className="animate-spin motion-reduce:animate-none" />
        </span>
      )}
    </button>
  );
}

/** WhatsApp keeps its green on the icon only; the button around it stays outlined (button rule, ADMIN-DESIGN §4) */
export const WhatsAppIcon = () => <MessageCircle aria-hidden size={16} className="shrink-0 text-[var(--color-icon-success)]" data-whatsapp-icon />;

/** "Hors ligne" across a page whose fields save themselves; nothing at all while online */
export function OfflineBanner({ lang: forcedLang }: { lang?: KitLang }) {
  const t = kitText(useKitLang(forcedLang));
  const online = useOnline();
  // the live region is always there: a screen reader only reads what changes inside one it knows
  return (
    <div role="status" data-offline-banner={online ? undefined : ""}>
      {!online && (
        <p className="mb-4 flex items-center gap-2 rounded-[var(--radius-container)] border border-[var(--color-border-warning)] bg-[var(--color-warning-muted)] px-4 py-3 text-sm text-[var(--color-on-warning-muted)]">
          <WifiOff aria-hidden size={16} className="shrink-0" />
          {t.offlineBanner}
        </p>
      )}
    </div>
  );
}

/** a fact that is only read: money, client, tracking link. Facts that change are `InlineSelect` and `InlineInput` */
export function RecordFact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 text-sm", className)} data-record-fact>
      <span className="text-[var(--color-text-secondary)]">{label}</span>
      {/* on a phone a link in a fact is a tap target like any other: 44 px */}
      <div className="[overflow-wrap:anywhere] max-md:[&_a]:inline-flex max-md:[&_a]:min-h-11 max-md:[&_a]:items-center text-[var(--color-text-primary)] tabular-nums">{children}</div>
    </div>
  );
}

/**
 * The page of one record: a request, a quote, an order (spec D4).
 *
 *   <RecordLayout back={{ label: "Commandes", href: "/admin/orders" }} title="C-2026-0004 · Salma B."
 *     status={<Badge … />} primary={{ label: "Lancer la fabrication", onSelect: start }}
 *     menu={[…]} facts={<><InlineSelect … /><RecordFact label="Client">…</RecordFact></>}>
 *     the work: lines, conversation, steps
 *   </RecordLayout>
 *
 * - `primary` is data, not a node, so a page cannot pass two: the one next step for where the
 *   record stands. `secondary` is for the rare second step ("Envoyer") and is always outlined.
 *   Everything else goes in `menu`.
 * - `facts` holds each standing fact once (CON-131): do not repeat them in the main column.
 * - It fills the width its parent gives it. The rail is 320 px beside the main column from a
 *   1024 px window, as long as the parent has room for both (a split view may not); otherwise the
 *   facts are a compact block above the main column.
 * - Header, facts, main column is also the order in the page, so Tab and a screen reader meet
 *   where the record stands before the work on it, at every width.
 */
export function RecordLayout({
  back,
  title,
  status,
  primary,
  secondary,
  menu,
  facts,
  factsLabel,
  children,
  lang: forcedLang,
}: {
  back: { label: string; href: string };
  title: string;
  /** a Badge: the state in a word */
  status?: ReactNode;
  primary?: RecordAction;
  secondary?: RecordAction;
  menu?: ActionMenuItem[];
  facts: ReactNode;
  /** the rail's name for a screen reader; "En bref" by default */
  factsLabel?: string;
  children: ReactNode;
  lang?: KitLang;
}) {
  const lang = useKitLang(forcedLang);
  const hasMenu = !!menu?.length;
  return (
    <div className="@container w-full min-w-0" data-record-layout>
      <OfflineBanner lang={lang} />
      <header className="flex flex-col gap-1 pb-4 sm:pb-6" data-record-header>
        <Link
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-[var(--radius-element)] text-sm text-[var(--color-text-secondary)] no-underline outline-none hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] md:min-h-9"
          data-record-back
        >
          <ArrowLeft aria-hidden size={16} className="shrink-0" />
          {back.label}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-h-9 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Heading level={1} className="min-w-0 [overflow-wrap:anywhere]">{title}</Heading>
            {status}
          </div>
          {(primary || secondary || hasMenu) && (
            <div className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:justify-end" data-record-actions>
              {primary && <ActionButton action={primary} look={primaryLook} hook="primary" />}
              {secondary && <ActionButton action={secondary} look={quietLook} hook="secondary" />}
              {hasMenu && <ActionMenu items={menu} lang={lang} />}
            </div>
          )}
        </div>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:@min-[40rem]:grid-cols-[minmax(0,1fr)_20rem] lg:@min-[40rem]:gap-6">
        <aside
          aria-label={factsLabel ?? kitText(lang).facts}
          className={cn(
            cardLook,
            // compact: the facts side by side, two across on a phone
            "grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-3 @min-[40rem]:grid-cols-[repeat(3,minmax(0,1fr))]",
            // the rail: one column on the right that stays in view under the top bar, and scrolls on
            // its own when it is taller than the window
            "lg:@min-[40rem]:sticky lg:@min-[40rem]:top-[calc(var(--_app-shell-header-height,0px)+1rem)] lg:@min-[40rem]:col-start-2 lg:@min-[40rem]:row-start-1 lg:@min-[40rem]:max-h-[calc(100dvh-var(--_app-shell-header-height,0px)-2rem)] lg:@min-[40rem]:grid-cols-[minmax(0,1fr)] lg:@min-[40rem]:gap-y-4 lg:@min-[40rem]:overflow-y-auto",
          )}
          data-record-facts
        >
          {facts}
        </aside>
        <div className="flex min-w-0 flex-col gap-4 lg:@min-[40rem]:col-start-1 lg:@min-[40rem]:row-start-1" data-record-main>
          {children}
        </div>
      </div>
    </div>
  );
}
