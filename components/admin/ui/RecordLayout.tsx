"use client";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { ArrowLeft, ChevronDown, LoaderCircle, Maximize2, MessageCircle, Send, WifiOff, X } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { useKitLang } from "@/lib/admin/lang-context";
import { ActionMenu, type ActionMenuItem } from "./ActionMenu";
import { cardLook, primaryLook, quietLook } from "./looks";
import { type KitLang, kitText } from "./strings";
import { usePane } from "./SplitView";
import { useOnline } from "./useOnline";
import { usePhone } from "./usePhone";

/** one button of a record's header: a link (`href`) or an action (`onSelect`) */
export type RecordAction = {
  /** verb + object: "Lancer la fabrication" */
  label: string;
  icon?: ReactNode;
  /** running: the button keeps its width and takes no second press */
  busy?: boolean;
  disabled?: boolean;
  /** `data-` hooks for tests and the agent bridge: `{ reply: "whatsapp" }` gives `data-reply="whatsapp"` */
  data?: Record<string, string>;
} & (
  | {
      href: string;
      /** another site or app (wa.me, tel:, mailto:): a plain link, not the admin's router; a web address opens in a new tab */
      external?: boolean;
      /** runs too when the link is followed: a WhatsApp reply opens the app and is logged */
      onSelect?: () => void;
    }
  | { onSelect: () => void; href?: never; external?: never }
);

const paneLink = "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-element)] text-sm text-[var(--color-text-secondary)] no-underline outline-none hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)]";

const dataAttrs = (data?: Record<string, string>) => Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]));

function ActionButton({ action, look, hook }: { action: RecordAction; look: string; hook: "primary" | "secondary" }) {
  const { label, icon, busy, disabled, href, external, onSelect, data } = action;
  // on a phone the primary fills the bar, and a long label wraps instead of leaving the screen;
  // the second step is in "…" there (`RecordLayout`)
  const cls = cn(look, hook === "primary" ? "max-md:min-w-0 max-md:flex-1 max-md:whitespace-normal" : "max-md:hidden", "[&_svg]:size-4 [&_svg]:shrink-0");
  const off = disabled || busy;
  if (href !== undefined && !off) {
    const body = (
      <>
        {icon}
        {label}
      </>
    );
    return external ? (
      <a href={href} {...(/^https?:/.test(href) ? { target: "_blank", rel: "noopener" } : {})} onClick={onSelect} className={cls} data-record-action={hook} {...dataAttrs(data)}>
        {body}
      </a>
    ) : (
      <Link href={href} onClick={onSelect} className={cls} data-record-action={hook} {...dataAttrs(data)}>
        {body}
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
      {...dataAttrs(data)}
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

/**
 * "Envoyer ▾" (spec D10): every way of sending the record to the client (WhatsApp, e-mail, PDF)
 * in one outlined button, so they never outshout the one next step.
 */
function SendMenu({ items, lang }: { items: ActionMenuItem[]; lang: KitLang }) {
  return (
    <DropdownMenu
      items={items}
      presentation="adaptive"
      alignment="end"
      renderTrigger={(props) => (
        <button type="button" {...props} className={cn(quietLook, "max-md:hidden")} data-record-send>
          <Send aria-hidden size={16} className="shrink-0" />
          {kitText(lang).send}
          <ChevronDown aria-hidden size={16} className="shrink-0" />
        </button>
      )}
    />
  );
}

/** the second step as an entry of "…", for the phone's bar, which only has room for the primary */
function asItem({ label, icon, disabled, busy, href, external, onSelect }: RecordAction): ActionMenuItem {
  return {
    id: "secondary", label, icon, isDisabled: disabled || busy, onClick: onSelect, href,
    ...(external && /^https?:/.test(href) ? { target: "_blank", rel: "noopener" } : {}),
  };
}

/**
 * On a phone the buttons are at the bottom of the screen, and what they open (a form, a refusal)
 * is under the title, maybe far above: bring it into view. A form that puts the cursor in its
 * first field has done so already, and then nothing moves.
 */
function useShowIntro(phone: boolean) {
  const intro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = intro.current;
    if (!phone || !box) return;
    const seen = new MutationObserver((changes) => {
      const added = changes.flatMap((c) => [...c.addedNodes]).findLast((n) => n instanceof HTMLElement);
      if (!added) return;
      const { top, bottom } = added.getBoundingClientRect();
      if (bottom <= 0 || top >= window.innerHeight) added.scrollIntoView({ block: "center" });
    });
    seen.observe(box, { childList: true });
    return () => seen.disconnect();
  }, [phone]);
  return intro;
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
      {/* on a phone a link in a fact is a tap target like any other: 44 px. The margin gives the
          padding back, so its words stay level with the fact beside it, on two lines as on one (a
          long client name used to lie over the word after it) */}
      <div className="[overflow-wrap:anywhere] max-md:[&_a]:-my-3 max-md:[&_a]:inline-block max-md:[&_a]:min-h-11 max-md:[&_a]:py-3 max-md:[&_a]:min-w-11 text-[var(--color-text-primary)] tabular-nums">{children}</div>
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
 * - On a phone (below 768 px) the buttons are one bar at the bottom of the screen, in place of the
 *   tab bar (CON-186, spec D13): the primary, and "…", which then also holds the second step and
 *   the ways of sending. The same buttons, moved by CSS: a page never has two copies of one.
 * - Header, facts, main column is also the order in the page, so Tab and a screen reader meet
 *   where the record stands before the work on it, at every width.
 */
export function RecordLayout({
  back,
  title,
  status,
  primary,
  secondary,
  send,
  menu,
  facts,
  factsLabel,
  intro,
  children,
  lang: forcedLang,
}: {
  back: { label: string; href: string };
  title: string;
  /** a Badge: the state in a word */
  status?: ReactNode;
  primary?: RecordAction;
  secondary?: RecordAction;
  /** "Envoyer ▾": the ways of sending to the client. Empty or absent: no button */
  send?: ActionMenuItem[];
  menu?: ActionMenuItem[];
  /** under the title, full width: the reply state, a form the primary opened */
  intro?: ReactNode;
  facts: ReactNode;
  /** the rail's name for a screen reader; "En bref" by default */
  factsLabel?: string;
  children: ReactNode;
  lang?: KitLang;
}) {
  const lang = useKitLang(forcedLang);
  const phone = usePhone();
  const introBox = useShowIntro(phone);
  const hasSend = !!send?.length;
  // the bar of a phone has room for the primary and "…": the rest goes in "…", most used first
  const extra: ActionMenuItem[] = phone ? [...(secondary ? [asItem(secondary)] : []), ...(send ?? [])] : [];
  const items: ActionMenuItem[] = extra.length && menu?.length ? [...extra, { type: "divider" }, ...menu] : [...extra, ...(menu ?? [])];
  // beside its list (CON-185) the record has less room: the rail waits for a wider pane
  const pane = usePane();
  return (
    <div className="w-full min-w-0" data-record-layout>
      <OfflineBanner lang={lang} />
      <header className="flex flex-col gap-1 pb-4 sm:pb-6" data-record-header>
        {pane ? (
          <div className="flex items-center gap-4 text-sm text-[var(--color-text-secondary)]" data-record-pane>
            <button type="button" onClick={pane.close} className={paneLink} data-split-close><X aria-hidden size={16} className="shrink-0" />{kitText(lang).close}</button>
            <Link href={pane.full} className={paneLink} data-split-full><Maximize2 aria-hidden size={14} className="shrink-0" />{kitText(lang).openPage}</Link>
          </div>
        ) : (
        <Link
          href={back.href}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-[var(--radius-element)] text-sm text-[var(--color-text-secondary)] no-underline outline-none hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-9"
          data-record-back
        >
          <ArrowLeft aria-hidden size={16} className="shrink-0" />
          {back.label}
        </Link>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-h-9 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <Heading level={pane ? 2 : 1} tabIndex={-1} className="min-w-0 outline-none [overflow-wrap:anywhere]" data-record-title>{title}</Heading>
            {status}
          </div>
          {(primary || secondary || hasSend || items.length > 0) && (
            // the phone's bar. It takes the tab bar's place, see [data-record-actions] in shared.css
            <div
              className="flex min-w-0 items-center gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:justify-end max-md:border-t max-md:border-[var(--color-border)] max-md:bg-[var(--color-background-surface)] max-md:p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              data-record-actions
            >
              {primary && <ActionButton action={primary} look={primaryLook} hook="primary" />}
              {secondary && <ActionButton action={secondary} look={quietLook} hook="secondary" />}
              {hasSend && <SendMenu items={send} lang={lang} />}
              {items.length > 0 && <ActionMenu items={items} lang={lang} />}
            </div>
          )}
        </div>
        {intro && <div ref={introBox} className="flex min-w-0 flex-col gap-2 pt-2" data-record-intro>{intro}</div>}
      </header>
      {/* the container starts here, not around the header: some browsers pin a `fixed` bar to its
          container instead of the screen */}
      <div className="@container">
        <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-4", pane ? "@min-[56rem]:grid-cols-[minmax(0,1fr)_20rem] @min-[56rem]:gap-6" : "lg:@min-[40rem]:grid-cols-[minmax(0,1fr)_20rem] lg:@min-[40rem]:gap-6")}>
          <aside
            aria-label={factsLabel ?? kitText(lang).facts}
            className={cn(
              cardLook,
              // compact: the facts side by side, two across on a phone
              "grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-4 gap-y-3 @min-[40rem]:grid-cols-[repeat(3,minmax(0,1fr))]",
              // the rail: one column on the right that stays in view under the top bar, and scrolls on
              // its own when it is taller than the window
              pane
                ? "@min-[56rem]:sticky @min-[56rem]:top-[calc(var(--_app-shell-header-height,0px)+1rem)] @min-[56rem]:col-start-2 @min-[56rem]:row-start-1 @min-[56rem]:max-h-[calc(100dvh-var(--_app-shell-header-height,0px)-2rem)] @min-[56rem]:grid-cols-[minmax(0,1fr)] @min-[56rem]:gap-y-4 @min-[56rem]:overflow-y-auto"
                : "lg:@min-[40rem]:sticky lg:@min-[40rem]:top-[calc(var(--_app-shell-header-height,0px)+1rem)] lg:@min-[40rem]:col-start-2 lg:@min-[40rem]:row-start-1 lg:@min-[40rem]:max-h-[calc(100dvh-var(--_app-shell-header-height,0px)-2rem)] lg:@min-[40rem]:grid-cols-[minmax(0,1fr)] lg:@min-[40rem]:gap-y-4 lg:@min-[40rem]:overflow-y-auto",
            )}
            data-record-facts
          >
            {facts}
          </aside>
          <div className={cn("flex min-w-0 flex-col gap-4", pane ? "@min-[56rem]:col-start-1 @min-[56rem]:row-start-1" : "lg:@min-[40rem]:col-start-1 lg:@min-[40rem]:row-start-1")} data-record-main>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
