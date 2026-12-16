"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Reorder, useDragControls } from "motion/react";
import { Button } from "@astryxdesign/core/Button";
import { Switch } from "@astryxdesign/core/Switch";
import { Sheet } from "@/components/admin/ui";
import { type NavEntry, type NavItem, type Sidebar, isGroup } from "@/lib/admin/nav";
import { type NavPrefs, applyPrefs, hideToggle, moveKey, setSectionOrder } from "@/lib/admin/prefs";
import { ICONS } from "./icons";

type Lang = "fr" | "en";

const TEXT = {
  fr: {
    title: "Personnaliser le menu",
    intro: "Masquez ce que vous n'ouvrez jamais et rangez le reste. Une page masquée reste accessible par la recherche (⌘K) et par son lien.",
    main: "Principal",
    below: "Sous le trait",
    account: "Menu du compte",
    show: (l: string) => `Afficher ${l}`,
    up: (l: string) => `Monter ${l}`,
    down: (l: string) => `Descendre ${l}`,
    drag: (l: string) => `Glisser ${l} pour le déplacer`,
    reset: "Rétablir",
    done: "Terminé",
  },
  en: {
    title: "Customise the menu",
    intro: "Hide what you never open and arrange the rest. A hidden page stays reachable by search (⌘K) and by its link.",
    main: "Main",
    below: "Below the line",
    account: "Account menu",
    show: (l: string) => `Show ${l}`,
    up: (l: string) => `Move ${l} up`,
    down: (l: string) => `Move ${l} down`,
    drag: (l: string) => `Drag ${l} to move it`,
    reset: "Reset",
    done: "Done",
  },
} as const;

const STEP =
  "flex size-11 items-center justify-center rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-background-hover)] hover:text-[var(--color-text-primary)] disabled:opacity-30 disabled:hover:bg-transparent md:size-8";

function Row({
  item,
  keys,
  prefs,
  onChange,
  lang,
}: {
  item: NavItem;
  keys: string[];
  prefs: NavPrefs;
  onChange: (p: NavPrefs) => void;
  lang: Lang;
}) {
  const t = TEXT[lang];
  const drag = useDragControls();
  const I = ICONS[item.icon];
  const at = keys.indexOf(item.key);
  const label = lang === "en" ? item.en : item.label;
  const shown = !prefs.hidden.includes(item.key);
  return (
    <Reorder.Item
      value={item.key}
      dragListener={false}
      dragControls={drag}
      className="flex items-center gap-1 rounded-md bg-[var(--color-background-surface)] py-0.5 pr-1"
      data-pref-row={item.key}
    >
      {/* drag by the handle only, so a tap on the switch never starts a drag; touch-none keeps the page from scrolling under the finger */}
      <span
        onPointerDown={(e) => drag.start(e)}
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-[var(--color-text-secondary)] active:cursor-grabbing md:size-8"
        aria-label={t.drag(label)}
        role="img"
      >
        <GripVertical aria-hidden="true" size={16} strokeWidth={1.75} />
      </span>
      <I aria-hidden="true" size={16} strokeWidth={1.75} className={shown ? "" : "opacity-40"} />
      <span className={`min-w-0 flex-1 truncate pl-1.5 text-sm ${shown ? "" : "text-[var(--color-text-secondary)]"}`}>{label}</span>
      <button type="button" className={STEP} aria-label={t.up(label)} disabled={at <= 0} onClick={() => onChange(moveKey(prefs, keys, item.key, -1))} data-pref-up={item.key}>
        <ArrowUp aria-hidden="true" size={16} strokeWidth={1.75} />
      </button>
      <button type="button" className={STEP} aria-label={t.down(label)} disabled={at >= keys.length - 1} onClick={() => onChange(moveKey(prefs, keys, item.key, 1))} data-pref-down={item.key}>
        <ArrowDown aria-hidden="true" size={16} strokeWidth={1.75} />
      </button>
      <span className="flex min-h-11 items-center pl-1 md:min-h-8" data-pref-switch={item.key}>
        <Switch label={t.show(label)} isLabelHidden value={shown} onChange={() => onChange(hideToggle(prefs, item.key))} />
      </span>
    </Reorder.Item>
  );
}

/**
 * The account menu's "Personnaliser le menu" (CON-91): each section with its entries, a switch to
 * show or hide each one, and a handle to drag it (or arrows for the keyboard) within its section.
 * Every change shows in the sidebar at once; Shell saves it to admin_prefs.
 */
export function NavEditor({
  open,
  onOpenChange,
  sidebar,
  prefs,
  onChange,
  onReset,
  lang: forcedLang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** the role's sidebar before any choice */
  sidebar: Sidebar;
  prefs: NavPrefs;
  onChange: (p: NavPrefs) => void;
  onReset: () => void;
  lang?: Lang;
}) {
  const lang = useKitLang(forcedLang);
  const t = TEXT[lang];
  // the person's order, with nothing hidden, so hidden entries stay here to be switched back on
  const arranged = applyPrefs(sidebar, { hidden: [], order: prefs.order }, null);
  const pages = (entries: NavEntry[]) => entries.filter((e): e is NavItem => !isGroup(e));
  const groups = (entries: NavEntry[]) => entries.filter(isGroup).map((g) => ({ key: g.key, label: lang === "en" ? g.en : g.label, items: g.items }));
  const sections = [
    { key: "principal", label: t.main, items: pages(arranged.top) },
    ...groups(arranged.top),
    ...groups(arranged.rest),
    { key: "dessous", label: t.below, items: pages(arranged.rest) },
    { key: "compte", label: t.account, items: arranged.account },
  ].filter((s) => s.items.length > 0);
  const changed = prefs.hidden.length > 0 || prefs.order.length > 0;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t.title}
      width={520}
      footer={
        <>
          <Button variant="secondary" label={t.reset} onClick={onReset} isDisabled={!changed} data-pref-reset />
          <Button variant="primary" label={t.done} onClick={() => onOpenChange(false)} />
        </>
      }
    >
      <p className="text-sm text-[var(--color-text-secondary)]">{t.intro}</p>
      <div className="-mx-1 flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 sm:max-h-[calc(75vh-220px)]" data-nav-editor>
        {sections.map((s) => {
          const keys = s.items.map((i) => i.key);
          return (
            <section key={s.key} aria-labelledby={`pref-${s.key}`} data-pref-section={s.key}>
              <h3 id={`pref-${s.key}`} className="pref-h">
                {s.label}
              </h3>
              <Reorder.Group
                axis="y"
                values={keys}
                onReorder={(next: string[]) => onChange(setSectionOrder(prefs, next))}
                className="flex flex-col"
                layoutScroll
              >
                {s.items.map((i) => (
                  <Row key={i.key} item={i} keys={keys} prefs={prefs} onChange={onChange} lang={lang} />
                ))}
              </Reorder.Group>
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
