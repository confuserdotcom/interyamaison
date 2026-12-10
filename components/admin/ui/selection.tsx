"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { clickRow, EMPTY, keepShown, selectedText, type Selection } from "@/lib/admin/selection";
import { type KitLang } from "./strings";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Ticking rows to act on several at once (CON-92). A list gives `useSelection` its row ids as
 * shown; ViewTable and ViewCards take what it returns as `select`, and the page puts its actions
 * in a <SelectionBar>. A click (or x on a focused row) ticks one row, Shift+click ticks a range,
 * Escape lets go of them all. Rows a filter hides leave the selection.
 */
export type RowSelect = {
  on: (id: string) => boolean;
  toggle: (id: string, range: boolean) => void;
  /** every shown row ticked, some, or none: the header box of a table */
  all: boolean | "some";
  toggleAll: () => void;
  /** a box's name for a screen reader, e.g. "Sélectionner Salma Berrada" */
  label: (id: string) => string;
};

const TEXT = {
  fr: { select: (name: string) => `Sélectionner ${name}`, all: "Tout sélectionner", clear: "Tout désélectionner", bar: "Sélection" },
  en: { select: (name: string) => `Select ${name}`, all: "Select all", clear: "Clear selection", bar: "Selection" },
} as const;

export function useSelection(order: readonly string[], name: (id: string) => string, lang: KitLang = "fr") {
  const [raw, setSel] = useState<Selection>(EMPTY);
  // rows a filter or a search hid leave the selection, worked out on render so nothing lags a frame
  const sel = keepShown(raw, order);
  const count = sel.ids.size;
  const clear = useCallback(() => setSel(EMPTY), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || typing(e.target)) return;
      // an open dialog or sheet takes its own keys
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (e.key === "Escape" && count) {
        setSel(EMPTY);
        return;
      }
      // x (Shift+x for a range) ticks the row whose main link has focus, as j / k left it
      if (e.key.toLowerCase() !== "x" || !(document.activeElement instanceof HTMLElement)) return;
      const box = document.activeElement.closest("tr, li")?.querySelector<HTMLInputElement>("input[data-select-box]");
      if (!box || !document.activeElement.matches("a.dt-main")) return;
      e.preventDefault();
      box.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: e.shiftKey }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count]);

  const select: RowSelect = useMemo(
    () => ({
      on: (id) => sel.ids.has(id),
      toggle: (id, range) => setSel((s) => clickRow(keepShown(s, order), id, order, range)),
      all: count === 0 ? false : count === order.length ? true : "some",
      toggleAll: () => setSel(count === order.length ? EMPTY : { ids: new Set(order), anchor: null }),
      label: (id) => TEXT[lang].select(name(id)),
    }),
    [sel, count, order, name, lang],
  );

  return { select, ids: [...sel.ids], count, clear };
}

/** a row's tick box: 44 px to tap on a phone, the box itself stays small */
export function SelectBox({ checked, onToggle, label, className }: { checked: boolean | "some"; onToggle: (range: boolean) => void; label: string; className?: string }) {
  return (
    <label className={cn("relative z-[1] -m-2 inline-flex size-11 cursor-pointer items-center justify-center md:size-9", className)}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked === true}
        ref={(el) => {
          if (el) el.indeterminate = checked === "some";
        }}
        onChange={() => {}}
        onClick={(e) => onToggle(e.shiftKey)}
        className="size-4 cursor-pointer accent-[var(--color-accent)]"
        data-select-box
      />
    </label>
  );
}

/**
 * The bar that shows while rows are ticked: how many, the page's actions, and a way to let go.
 * It sits at the bottom of the list, in reach of the thumb, and says the count to screen readers.
 */
export function SelectionBar({ count, onClear, lang = "fr", children }: { count: number; onClear: () => void; lang?: KitLang; children: ReactNode }) {
  const t = TEXT[lang];
  if (!count) return null;
  return (
    <div
      role="region"
      aria-label={t.bar}
      className={cn(
        // above the tab bar below md (StickyAction's offset); a floating pill from sm up
        "sticky bottom-[calc(var(--adm-tabbar-h,0px)+env(safe-area-inset-bottom)+0.75rem)] z-30 mx-auto flex w-full flex-wrap items-center gap-2 sm:w-fit sm:flex-nowrap",
        "rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-popover)] p-2 pl-4 text-sm shadow-[var(--shadow-med)]",
        "transition-[opacity,translate] duration-150 starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none",
      )}
      data-selection-bar
    >
      <span className="mr-auto font-medium whitespace-nowrap tabular-nums sm:mr-2" aria-live="polite" data-selection-count>
        {selectedText(count, lang)}
      </span>
      {/* on a phone the actions take a row of their own, shared equally */}
      <div className="order-3 flex basis-full gap-2 sm:order-none sm:basis-auto [&>*]:flex-1 sm:[&>*]:flex-none">{children}</div>
      <button
        type="button"
        onClick={onClear}
        aria-label={t.clear}
        title={t.clear}
        className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-element)] text-[var(--color-icon-secondary)] outline-none hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] md:size-9"
        data-selection-clear
      >
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  );
}

export const selectAllLabel = (lang: KitLang = "fr") => TEXT[lang].all;
