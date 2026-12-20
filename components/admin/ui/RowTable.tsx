"use client";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { MotionConfig, Reorder, useDragControls } from "motion/react";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/admin/cn";
import { useKitLang } from "@/lib/admin/lang-context";
import { fieldLook, quietLook } from "./looks";
import { toast } from "./toast";

/** what the table says by itself; the page brings the column names and the rows' names */
const TEXT = {
  fr: {
    drag: (n: string) => `Déplacer ${n} : flèches haut et bas`, up: (n: string) => `Monter ${n}`, down: (n: string) => `Descendre ${n}`, remove: (n: string) => `Retirer ${n}`,
    removeShort: "Retirer", removed: (n: string) => `${n} : retiré`, undo: "Annuler", at: (n: string, i: number, of: number) => `${n}, position ${i} sur ${of}`,
  },
  en: {
    drag: (n: string) => `Move ${n}: up and down arrows`, up: (n: string) => `Move ${n} up`, down: (n: string) => `Move ${n} down`, remove: (n: string) => `Remove ${n}`,
    removeShort: "Remove", removed: (n: string) => `${n}: removed`, undo: "Undo", at: (n: string, i: number, of: number) => `${n}, position ${i} of ${of}`,
  },
} as const;

const iconLook =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-element)] text-[var(--color-icon-secondary)] outline-none hover:bg-[var(--color-overlay-hover)] hover:text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-30 @min-[38rem]:size-9";

export type RowColumn = {
  /** shown once above the column when the table is wide; each cell keeps its own label for a narrow one */
  label: string;
  /** a CSS grid track: "minmax(0,1fr)", "8rem" */
  width: string;
  align?: "end";
};
type Row = { key: string };

/**
 * A short list of things a person edits in place: sizes, finishes, the values of an option (CON-170).
 * Wide, it reads as a table. Narrow (a phone, or a split screen: it looks at its own width, not the
 * window's), each row is a block of labelled fields.
 *
 * - Order: drag the handle, or focus it and press the up and down arrows; on a phone, two buttons.
 * - Enter goes to the same field of the next row, and adds a row after the last one.
 * - Removing asks nothing: a toast brings the row back, at its place. A page that must ask first
 *   (CON-311: photos name this choice) gets the row in `onRemoving`, and removes it when it is ready,
 *   with what the undo must put back besides the row.
 *
 * The page owns the rows. `add` returns the new row's key, so the cursor lands in it.
 */
export function RowTable<R extends Row>({ label, rows, onChange, columns, children, nameOf, add, addLabel, addSlot, min = 0, empty, name, onRemoving }: {
  /** what the list is, for a screen reader */
  label: string;
  rows: R[];
  onChange: (next: R[] | ((now: R[]) => R[])) => void;
  columns: RowColumn[];
  /** the cells of one row, in the columns' order */
  children: (row: R, index: number) => ReactNode;
  nameOf: (row: R, index: number) => string;
  add: () => string;
  addLabel: string;
  /** in place of the plain "add" button: a menu of ready-made rows */
  addSlot?: (focusRow: (key: string) => void) => ReactNode;
  /** the last rows that cannot be removed */
  min?: number;
  empty?: ReactNode;
  /** data-row-table, for tests and the agent bridge */
  name: string;
  /**
   * Called before a row goes. Return true to take over: the row stays until `remove` is called;
   * `undo`, if given, runs too when the toast's "Annuler" brings the row back.
   */
  onRemoving?: (row: R, remove: (also?: { undo: () => void }) => void) => boolean;
}) {
  const t = TEXT[useKitLang()];
  const box = useRef<HTMLDivElement>(null);
  const [said, say] = useState("");
  /** where the cursor goes once the rows have been drawn again */
  const want = useRef<{ key: string; part: "field" | "handle" | "remove" } | null>(null);
  useEffect(() => {
    const w = want.current;
    if (!w || !box.current) return;
    const row = [...box.current.querySelectorAll<HTMLElement>("[data-row]")].find((e) => e.dataset.row === w.key);
    const at = w.key === "" ? box.current.querySelector<HTMLElement>("[data-row-add] button, button[data-row-add]")
      // a row's first field; one with only a menu or a colour takes its first button that shows
      : w.part === "field" ? row?.querySelector<HTMLElement>("input:not([type=color]), select") ?? [...(row?.querySelectorAll<HTMLElement>("button") ?? [])].find((b) => b.checkVisibility())
      : row?.querySelector<HTMLElement>(w.part === "handle" ? "[data-row-handle]" : "[data-row-remove]");
    if (!at) return;
    want.current = null;
    at.focus();
  });

  const focusRow = (key: string) => { want.current = { key, part: "field" }; };
  const addRow = () => focusRow(add());
  const move = (from: number, by: number, part?: "handle") => {
    const to = from + by;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    if (part) want.current = { key: rows[from].key, part };
    say(t.at(nameOf(rows[from], from), to + 1, rows.length));
    onChange(next);
  };
  const remove = (i: number) => {
    const row = rows[i], n = nameOf(row, i);
    const go = (also?: { undo: () => void }) => {
      const near = rows[i + 1] ?? rows[i - 1];
      want.current = { key: near && rows.length - 1 > min ? near.key : "", part: "remove" };
      onChange((now) => now.filter((r) => r.key !== row.key));
      toast(t.removed(n), {
        action: { label: t.undo, onAction: () => { want.current = { key: row.key, part: "field" }; onChange((now) => (now.some((r) => r.key === row.key) ? now : [...now.slice(0, i), row, ...now.slice(i)])); also?.undo(); } },
      });
    };
    if (onRemoving?.(row, go)) return;
    go();
  };
  const onEnter = (e: KeyboardEvent, i: number) => {
    const field = e.target;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !(field instanceof HTMLInputElement) || field.type === "color" || field.type === "checkbox") return;
    e.preventDefault();
    const list = [...(box.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const at = [...list[i].querySelectorAll("input")].indexOf(field);
    const below = list[i + 1]?.querySelectorAll("input")[at];
    if (below) below.focus();
    else { field.blur(); addRow(); }
  };

  const cols = { "--cols": `2.25rem ${columns.map((c) => c.width).join(" ")} 2.25rem` } as React.CSSProperties;
  const wide = "@min-[38rem]:grid @min-[38rem]:grid-cols-[var(--cols)] @min-[38rem]:gap-x-2";
  return (
    <div ref={box} className="@container flex min-w-0 flex-col gap-3" style={cols} data-row-table={name}>
      {rows.length > 0 ? (
        <div className="min-w-0">
          <div aria-hidden className={cn("hidden border-b border-[var(--color-border)] pb-2 text-sm text-[var(--color-text-secondary)]", wide)}>
            <span />
            {columns.map((c) => <span key={c.label} className={cn("truncate", c.align === "end" && "text-end")}>{c.label}</span>)}
            <span />
          </div>
          <MotionConfig reducedMotion="user">
            <Reorder.Group axis="y" values={rows.map((r) => r.key)} onReorder={(keys: string[]) => onChange(keys.flatMap((k) => rows.find((r) => r.key === k) ?? []))} aria-label={label} className="m-0 flex list-none flex-col gap-3 p-0 @min-[38rem]:gap-0">
              {rows.map((row, i) => (
                <TableRow
                  key={row.key} id={row.key} wide={wide} name={nameOf(row, i)} t={t} first={i === 0} last={i === rows.length - 1} fixed={rows.length <= min}
                  onMove={(by, part) => move(i, by, part)} onRemove={() => remove(i)} onKeyDown={(e) => onEnter(e, i)}
                >
                  {children(row, i)}
                </TableRow>
              ))}
            </Reorder.Group>
          </MotionConfig>
        </div>
      ) : empty && <p className="rounded-[var(--radius-element)] border border-dashed border-[var(--color-border-emphasized)] px-4 py-5 text-center text-sm text-[var(--color-text-secondary)]">{empty}</p>}
      <div className="flex" data-row-add>
        {addSlot ? <Slot draw={addSlot} focusRow={focusRow} /> : (
          <button type="button" className={cn(quietLook, "@max-[38rem]:w-full")} onClick={addRow}><Plus aria-hidden size={16} strokeWidth={1.75} />{addLabel}</button>
        )}
      </div>
      <span className="sr-only" role="status">{said}</span>
    </div>
  );
}

/** the page's own add button: drawn as a component, so `focusRow` is only called when something is pressed */
const Slot = ({ draw, focusRow }: { draw: (focusRow: (key: string) => void) => ReactNode; focusRow: (key: string) => void }) => draw(focusRow);

function TableRow({ id, wide, name, t, first, last, fixed, onMove, onRemove, onKeyDown, children }: {
  id: string; wide: string; name: string; t: (typeof TEXT)["fr"] | (typeof TEXT)["en"]; first: boolean; last: boolean; fixed: boolean;
  onMove: (by: number, part?: "handle") => void; onRemove: () => void; onKeyDown: (e: KeyboardEvent) => void; children: ReactNode;
}) {
  const drag = useDragControls();
  return (
    <Reorder.Item
      value={id} dragListener={false} dragControls={drag} layout="position" onKeyDown={onKeyDown} data-row={id}
      className={cn(
        "group relative min-w-0 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-3",
        "grid grid-cols-2 items-start gap-3",
        "@min-[38rem]:rounded-none @min-[38rem]:border-x-0 @min-[38rem]:border-t-0 @min-[38rem]:px-0 @min-[38rem]:py-2", wide,
      )}
    >
      <button
        type="button" aria-label={t.drag(name)} data-row-handle
        // touch-none: the page must not scroll under the finger that drags
        className={cn(iconLook, "hidden cursor-grab touch-none active:cursor-grabbing @min-[38rem]:inline-flex")}
        onPointerDown={(e) => drag.start(e)}
        onKeyDown={(e) => {
          const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
          if (by) { e.preventDefault(); onMove(by, "handle"); }
        }}
      >
        <GripVertical aria-hidden size={16} strokeWidth={1.75} />
      </button>
      {children}
      <div className="col-span-2 flex items-center gap-1 @min-[38rem]:col-span-1">
        <button type="button" className={cn(iconLook, "@min-[38rem]:hidden")} aria-label={t.up(name)} disabled={first} onClick={() => onMove(-1)} data-row-up><ArrowUp aria-hidden size={18} strokeWidth={1.75} /></button>
        <button type="button" className={cn(iconLook, "@min-[38rem]:hidden")} aria-label={t.down(name)} disabled={last} onClick={() => onMove(1)} data-row-down><ArrowDown aria-hidden size={18} strokeWidth={1.75} /></button>
        <button
          type="button" aria-label={t.remove(name)} disabled={fixed} onClick={onRemove} data-row-remove
          className={cn(iconLook, "ms-auto w-auto gap-2 px-3 text-sm hover:text-[var(--color-text-error)] @min-[38rem]:ms-0 @min-[38rem]:px-0")}
        >
          <Trash2 aria-hidden size={16} strokeWidth={1.75} /><span className="@min-[38rem]:hidden">{t.removeShort}</span>
        </button>
      </div>
    </Reorder.Item>
  );
}

/** one cell: the label is above the field on a narrow table, and only read aloud on a wide one */
export function RowCell({ label, error, full, children }: {
  label: string;
  error?: string;
  /** takes the whole line of a narrow row */
  full?: boolean;
  children: (a: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", full && "col-span-2 @min-[38rem]:col-span-1")}>
      <label htmlFor={id} className="text-sm font-medium text-[var(--color-text-primary)] @min-[38rem]:sr-only">{label}</label>
      {children({ id, ...(error ? { "aria-invalid": true as const, "aria-describedby": `${id}-err` } : {}) })}
      {error && <p id={`${id}-err`} className="field-error text-sm text-[var(--color-text-error)]">{error}</p>}
    </div>
  );
}

/** a field of the kit, red while its value is refused */
export const invalidLook = "aria-invalid:border-[var(--color-border-error)]";

/** an amount in whole dirhams, kept as typed until it is read */
export function MoneyInput({ value, onChange, plus, ...a }: {
  value: string; onChange: (v: string) => void; plus?: boolean; id: string; "aria-describedby"?: string; "aria-invalid"?: true; placeholder?: string;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <span className="relative block">
      {plus && <span aria-hidden className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-[var(--color-text-secondary)]">+</span>}
      <input {...a} value={value} onChange={(e) => onChange(e.target.value)} inputMode="numeric" autoComplete="off" className={cn(fieldLook, invalidLook, "pe-10 text-end tabular-nums")} />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-[var(--color-text-secondary)]">DH</span>
    </span>
  );
}

/** a colour dot that opens the device's colour picker. A gradient (the multicolour neon) shows as it is until another colour is picked */
export function SwatchInput({ value, onChange, label, ...a }: { value: string; onChange: (v: string) => void; label: string; id?: string }) {
  const plain = /^#[0-9a-f]{6}$/i.test(value) ? value : "#cccccc"; // token-check: allow (a product's colour, not the page's)
  return (
    <span className="relative inline-flex size-11 items-center justify-center rounded-full focus-within:outline-2 focus-within:outline-solid focus-within:outline-[var(--color-accent)] @min-[38rem]:size-9" title={label}>
      <span aria-hidden className={cn("size-7 rounded-full border shadow-[inset_0_0_0_2px_var(--color-background-card)]", value ? "border-[var(--color-border-emphasized)]" : "border-dashed border-[var(--color-border-emphasized)]")} style={value ? { background: value } : undefined} />
      <input {...a} type="color" aria-label={label} value={plain} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </span>
  );
}
