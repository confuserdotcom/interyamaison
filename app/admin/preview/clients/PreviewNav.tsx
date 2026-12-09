"use client";
import { ChevronRight, Percent, TicketPercent, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { SideNav, SideNavItem, SideNavSection } from "@astryxdesign/core/SideNav";
import { ICONS } from "../../(app)/icons";

/*
 * CON-86 prototype: the sidebar with sections that fold, entries inside an entry (saved views
 * under Clients), a Prix section, a rail folded with "[" and icons that move a little on hover.
 * Preview only; the real one reads lib/admin/nav.ts and keeps its state in the adm-nav cookie.
 */

/** how each icon moves on hover: a tool taps, a box lifts, a cog turns */
type Motion = "tap" | "lift" | "turn" | "pop";
type Entry = { label: string; href: string; I: LucideIcon; motion: Motion; count?: number; sub?: { label: string; href: string; count?: number }[] };
type Section = { key: string; label: string; entries: Entry[] };

const PRIMARY: Entry[] = [
  { label: "Aujourd'hui", href: "#today", I: ICONS.house, motion: "lift" },
  { label: "Boîte", href: "#inbox", I: ICONS.inbox, motion: "pop", count: 3 },
  { label: "Commandes", href: "#orders", I: ICONS.package, motion: "lift" },
  {
    label: "Clients",
    href: "#clients",
    I: ICONS.users,
    motion: "pop",
    sub: [
      { label: "À relancer", href: "#clients-relancer", count: 4 },
      { label: "Oujda, en commande", href: "#clients-oujda" },
    ],
  },
];

const SECTIONS: Section[] = [
  { key: "ventes", label: "Ventes", entries: [
    { label: "Devis", href: "#quotes", I: ICONS["file-text"], motion: "lift" },
    { label: "Factures", href: "#invoices", I: ICONS.receipt, motion: "lift" },
    { label: "Après-vente", href: "#sav", I: ICONS["life-buoy"], motion: "turn" },
  ] },
  { key: "atelier", label: "Atelier", entries: [
    { label: "Production", href: "#production", I: ICONS.hammer, motion: "tap" },
    { label: "Livraisons", href: "#deliveries", I: ICONS.truck, motion: "lift" },
    { label: "Agenda", href: "#calendar", I: ICONS.calendar, motion: "pop" },
  ] },
  { key: "prix", label: "Prix", entries: [
    { label: "Tarifs", href: "#prices", I: Percent, motion: "turn" },
    { label: "Promotions", href: "#promotions", I: TicketPercent, motion: "tap" },
  ] },
  { key: "stock", label: "Stock", entries: [
    { label: "Matériaux", href: "#stock", I: ICONS.boxes, motion: "lift" },
    { label: "Achats", href: "#purchases", I: ICONS["clipboard-list"], motion: "lift" },
    { label: "Fournisseurs", href: "#suppliers", I: ICONS.factory, motion: "pop" },
  ] },
  { key: "catalogue", label: "Catalogue", entries: [
    { label: "Produits", href: "#products", I: ICONS.tag, motion: "tap" },
    { label: "Boutique", href: "#shop", I: ICONS.store, motion: "lift" },
    { label: "Journal", href: "#journal", I: ICONS.newspaper, motion: "lift" },
  ] },
  { key: "pilotage", label: "Pilotage", entries: [
    { label: "Tableau de bord", href: "#dashboard", I: ICONS.chart, motion: "pop" },
    { label: "Réglages", href: "#settings", I: ICONS.settings, motion: "turn" },
  ] },
];

/* the hover motions, in CSS so they cost nothing and switch off with reduced motion */
const CSS = `
[data-nav-preview] .ai{display:inline-flex;transform-origin:50% 60%}
@media (prefers-reduced-motion: no-preference){
  [data-nav-preview] a:hover .ai[data-m="tap"],[data-nav-preview] a:focus-visible .ai[data-m="tap"]{animation:ai-tap .32s cubic-bezier(.2,0,0,1)}
  [data-nav-preview] a:hover .ai[data-m="lift"],[data-nav-preview] a:focus-visible .ai[data-m="lift"]{animation:ai-lift .28s cubic-bezier(.2,0,0,1)}
  [data-nav-preview] a:hover .ai[data-m="turn"],[data-nav-preview] a:focus-visible .ai[data-m="turn"]{animation:ai-turn .4s cubic-bezier(.2,0,0,1)}
  [data-nav-preview] a:hover .ai[data-m="pop"],[data-nav-preview] a:focus-visible .ai[data-m="pop"]{animation:ai-pop .26s cubic-bezier(.2,0,0,1)}
  [data-nav-preview] [aria-current="page"] .ai{animation:ai-pop .26s cubic-bezier(.2,0,0,1)}
}
@keyframes ai-tap{0%{transform:rotate(0)}40%{transform:rotate(-18deg)}70%{transform:rotate(6deg)}100%{transform:rotate(0)}}
@keyframes ai-lift{0%{transform:translateY(0)}45%{transform:translateY(-2px)}100%{transform:translateY(0)}}
@keyframes ai-turn{0%{transform:rotate(0)}100%{transform:rotate(90deg)}}
@keyframes ai-pop{0%{transform:scale(1)}45%{transform:scale(1.14)}100%{transform:scale(1)}}
`;

function Icon({ e, bold }: { e: Entry; bold?: boolean }) {
  const I = e.I;
  return (
    <span className="ai" data-m={e.motion}>
      <I aria-hidden="true" strokeWidth={bold ? 2.25 : 1.75} size={18} />
    </span>
  );
}

function Count({ n, alert }: { n?: number; alert?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={
        alert
          ? "min-w-5 rounded-full bg-[var(--color-error)] px-1.5 text-center text-[11px] leading-5 font-semibold text-[var(--color-on-error)]"
          : "text-xs tabular-nums text-[var(--color-text-secondary)]"
      }
    >
      {n}
    </span>
  );
}

function Row({ e, here, go }: { e: Entry; here: string; go: (h: string) => void }) {
  const sel = here === e.href;
  const click = (h: string) => (ev: React.MouseEvent) => {
    ev.preventDefault();
    go(h);
  };
  if (e.sub) {
    return (
      <SideNavItem
        label={e.label}
        href={e.href}
        onClick={click(e.href)}
        icon={<Icon e={e} />}
        selectedIcon={<Icon e={e} bold />}
        isSelected={sel}
        collapsible
      >
        {e.sub.map((s) => (
          <SideNavItem
            key={s.href}
            label={s.label}
            href={s.href}
            onClick={click(s.href)}
            isSelected={here === s.href}
            endContent={<Count n={s.count} />}
            size="sm"
          />
        ))}
      </SideNavItem>
    );
  }
  return (
    <SideNavItem
      label={e.label}
      href={e.href}
      onClick={click(e.href)}
      icon={<Icon e={e} />}
      selectedIcon={<Icon e={e} bold />}
      isSelected={sel}
      endContent={<Count n={e.count} alert={e.href === "#inbox"} />}
    />
  );
}

/** a section whose title folds it; the section holding the current page never folds */
function Folding({ s, open, toggle, here, go, rail }: { s: Section; open: boolean; toggle: () => void; here: string; go: (h: string) => void; rail: boolean }) {
  const reduce = useReducedMotion();
  const holdsHere = s.entries.some((e) => e.href === here);
  const shown = open || holdsHere || rail;
  return (
    <SideNavSection
      title={s.label}
      endContent={
        rail ? undefined : (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={shown}
            aria-label={`${shown ? "Replier" : "Déplier"} ${s.label}`}
            disabled={holdsHere}
            className="-mr-1 flex size-6 items-center justify-center rounded text-[var(--color-text-secondary)] hover:bg-[var(--color-background-hover,rgba(0,0,0,.05))] hover:text-[var(--color-text-primary)] disabled:opacity-40"
            data-section-toggle={s.key}
          >
            <ChevronRight aria-hidden="true" size={14} strokeWidth={2} className={`transition-transform duration-150 motion-reduce:transition-none ${shown ? "rotate-90" : ""}`} />
          </button>
        )
      }
    >
      <AnimatePresence initial={false}>
        {shown && (
          <motion.div
            key="entries"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
            style={{ overflow: "hidden" }}
          >
            {s.entries.map((e) => (
              <Row key={e.href} e={e} here={here} go={go} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </SideNavSection>
  );
}

export function PreviewNav({ footer }: { footer?: ReactNode }) {
  const [here, setHere] = useState("#clients");
  const [rail, setRail] = useState(false);
  const [closed, setClosed] = useState<Set<string>>(() => new Set(["stock", "catalogue", "pilotage"]));

  // "[" folds the rail, as in Linear; never while typing in a field
  useEffect(() => {
    const on = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (ev.key === "[" && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        ev.preventDefault();
        setRail((r) => !r);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const toggle = (k: string) =>
    setClosed((c) => {
      const n = new Set(c);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div data-nav-preview className="contents">
      <style>{CSS}</style>
      <SideNav
        aria-label="Admin"
        collapsible={{ isCollapsed: rail, onCollapsedChange: setRail, hasButton: true, buttonLabel: rail ? "Déplier le menu ( [ )" : "Replier le menu ( [ )" }}
        data-nav="side"
        footer={footer}
      >
        <SideNavSection title="Principal" isHeaderHidden>
          {PRIMARY.map((e) => (
            <Row key={e.href} e={e} here={here} go={setHere} />
          ))}
        </SideNavSection>
        {SECTIONS.map((s) => (
          <Folding key={s.key} s={s} open={!closed.has(s.key)} toggle={() => toggle(s.key)} here={here} go={setHere} rail={rail} />
        ))}
      </SideNav>
    </div>
  );
}
