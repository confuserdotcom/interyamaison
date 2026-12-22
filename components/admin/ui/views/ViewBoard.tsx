"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ArrowRightLeft, GripVertical } from "lucide-react";
import { cn } from "@/lib/admin/cn";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "../menu";
import { Segmented } from "../segmented";
import { viewText, type ViewLang } from "./strings";
import type { ViewField } from "./types";

export type BoardItem = { id: string; title: string; href: string; column: string };

type Lift = { id: string; from: string; over: string; by: "key" | "pointer"; dx: number; dy: number };

/**
 * The board layout: one column per value of the grouped field (Étape: Nouveau, Devis envoyé…),
 * each with its count. When the page passes `onMove`, cards can be moved:
 * - mouse or pen: drag the grip;
 * - keyboard: Space on the grip picks the card up, arrows move it, Space drops, Escape cancels;
 *   each step is read out;
 * - phone: one column at a time (switch above), and "Déplacer vers" on each card.
 * The move shows at once; if `onMove` fails the card goes back. No drag library (AGENTS.md).
 */
export function ViewBoard<T extends BoardItem>({
  field,
  items,
  render,
  onMove,
  lang: forcedLang,
}: {
  /** the grouped field: its options are the columns, in order */
  field: ViewField;
  items: readonly T[];
  /** the card's body under its title (meta, amount, badge) */
  render?: (item: T) => ReactNode;
  /** given only when the field can be changed here; throw to put the card back */
  onMove?: (item: T, to: string) => Promise<void> | void;
  lang?: ViewLang;
}) {
  const lang = useKitLang(forcedLang);
  const t = viewText(lang);
  const hint = useId();
  const cols = field.options;
  const colLabel = (v: string) => cols.find((c) => c.value === v)?.label ?? v;

  // moves shown before the server confirms them
  const [moved, setMoved] = useState<Record<string, string>>({});
  const [lift, setLift] = useState<Lift | null>(null);
  const [said, setSaid] = useState("");
  // a keyboard lift shows the card in its new column; a pointer lift leaves it where it was
  // (moving it would remount it and drop the pointer), the target column lights up instead
  const columnOf = (it: T) => (lift?.id === it.id && lift.by === "key" ? lift.over : (moved[it.id] ?? it.column));

  const firstFull = cols.find((c) => items.some((i) => i.column === c.value))?.value ?? cols[0]?.value ?? "";
  const [phoneCol, setPhoneCol] = useState(firstFull);

  // a card that changes column is a new element: keep keyboard focus on its grip
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (!refocus.current) return;
    document.querySelector<HTMLElement>(`[data-board-grip="${CSS.escape(refocus.current)}"]`)?.focus();
    refocus.current = null;
  });

  async function move(item: T, to: string) {
    const from = moved[item.id] ?? item.column;
    if (to === from || !onMove) return;
    setMoved((m) => ({ ...m, [item.id]: to }));
    setSaid(t.dropped(item.title, colLabel(to)));
    try {
      await onMove(item, to);
    } catch {
      setMoved((m) => ({ ...m, [item.id]: from }));
      setSaid(t.cancelled(item.title));
    }
  }

  function onGripKey(e: KeyboardEvent, item: T) {
    const cur = moved[item.id] ?? item.column;
    if (!lift || lift.id !== item.id) {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setLift({ id: item.id, from: cur, over: cur, by: "key", dx: 0, dy: 0 });
        setSaid(t.picked(item.title, colLabel(cur)));
      }
      return;
    }
    const i = cols.findIndex((c) => c.value === lift.over);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      e.preventDefault();
      const over = cols[Math.max(0, Math.min(cols.length - 1, i + step))].value;
      setLift({ ...lift, over });
      setPhoneCol(over);
      setSaid(t.over(colLabel(over)));
      refocus.current = item.id;
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      setLift(null);
      refocus.current = item.id;
      void move(item, lift.over);
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      setLift(null);
      setPhoneCol(lift.from);
      refocus.current = e.key === "Escape" ? item.id : null;
      setSaid(t.cancelled(item.title));
    }
  }

  // pointer: the grip holds the pointer; the column under it is where the card will land
  const start = useRef<{ x: number; y: number } | null>(null);
  function onGripDown(e: PointerEvent) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY };
  }
  function onGripMove(e: PointerEvent, item: T) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!lift && Math.hypot(dx, dy) < 4) return; // a click, not a drag
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-board-column]")?.dataset.boardColumn;
    const cur = moved[item.id] ?? item.column;
    setLift((l) => ({ id: item.id, from: cur, over: under ?? l?.over ?? cur, by: "pointer", dx, dy }));
  }
  function onGripUp(item: T) {
    start.current = null;
    if (lift?.id === item.id && lift.by === "pointer") void move(item, lift.over);
    setLift(null);
  }

  return (
    <div data-view-board>
      <p id={hint} className="sr-only">
        {t.dragHint}
      </p>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {said}
      </p>

      {/* phone: one column at a time */}
      <div className="-mx-4 mb-3 overflow-x-auto px-4 md:hidden">
        <Segmented
          label={t.column}
          value={phoneCol}
          onValueChange={setPhoneCol}
          options={cols.map((c) => ({ value: c.value, label: `${c.label} ${items.filter((i) => columnOf(i) === c.value).length}` }))}
          data-board-switch
        />
      </div>

      <div className="flex gap-3 md:overflow-x-auto md:pb-2">
        {cols.map((c) => {
          const here = items.filter((i) => columnOf(i) === c.value);
          const target = lift !== null && lift.over === c.value && lift.from !== c.value;
          return (
            <section
              key={c.value}
              aria-label={`${c.label}, ${t.count(here.length)}`}
              data-board-column={c.value}
              className={cn(
                "w-full shrink-0 flex-col gap-2 rounded-[var(--radius-container)] bg-[var(--color-background-muted)] p-2 transition-[box-shadow] md:flex md:w-auto md:min-w-44 md:flex-1 md:basis-0",
                c.value === phoneCol ? "flex" : "hidden",
                target && "shadow-[inset_0_0_0_2px_var(--color-accent)]",
              )}
            >
              <h3 className="flex items-center justify-between px-1.5 pt-1 text-sm font-semibold">
                {c.label}
                <span className="text-xs font-medium tabular-nums text-[var(--color-text-secondary)]">{here.length}</span>
              </h3>
              <ul className="flex min-h-16 flex-col gap-2" data-list>
                {here.length === 0 && (
                  <li className="grid min-h-16 place-items-center rounded-[var(--radius-element)] border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
                    {t.emptyColumn}
                  </li>
                )}
                {here.map((it) => {
                  const lifted = lift?.id === it.id;
                  return (
                    <li
                      key={it.id}
                      data-board-card={it.id}
                      style={lifted && lift.by === "pointer" ? { translate: `${lift.dx}px ${lift.dy}px` } : undefined}
                      className={cn(
                        "group relative flex items-start gap-1 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] p-2.5 shadow-[var(--shadow-low)]",
                        lifted && "z-50 rotate-1 shadow-[var(--shadow-high)] ring-2 ring-[var(--color-accent)]",
                        lifted && lift.by === "pointer" && "pointer-events-none",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <Link href={it.href} className="dt-main text-sm font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
                          {it.title}
                        </Link>
                        {render && <div className="mt-1 text-sm text-[var(--color-text-secondary)]">{render(it)}</div>}
                      </div>
                      {onMove && (
                        <>
                          <button
                            type="button"
                            aria-label={`${t.move} : ${it.title}`}
                            aria-describedby={hint}
                            aria-pressed={lifted}
                            data-board-grip={it.id}
                            onKeyDown={(e) => onGripKey(e, it)}
                            onPointerDown={onGripDown}
                            onPointerMove={(e) => onGripMove(e, it)}
                            onPointerUp={() => onGripUp(it)}
                            onPointerCancel={() => { start.current = null; setLift(null); }}
                            onBlur={() => lift?.id === it.id && lift.by === "key" && !refocus.current && setLift(null)}
                            className="relative z-10 hidden size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-[var(--radius-element)] text-[var(--color-icon-secondary)] hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] active:cursor-grabbing md:inline-flex"
                          >
                            <GripVertical aria-hidden="true" size={16} strokeWidth={1.75} />
                          </button>
                          <Menu>
                            <MenuTrigger
                              aria-label={`${t.moveTo} : ${it.title}`}
                              className="relative z-10 inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-element)] text-[var(--color-icon-secondary)] hover:bg-[var(--color-overlay-hover)] md:hidden"
                            >
                              <ArrowRightLeft aria-hidden="true" size={16} strokeWidth={1.75} />
                            </MenuTrigger>
                            <MenuContent align="end">
                              <MenuGroup>
                                <MenuGroupLabel>{t.moveTo}</MenuGroupLabel>
                                <MenuRadioGroup name={t.moveTo} value={columnOf(it)} onValueChange={(to) => to && void move(it, to)}>
                                  {cols.map((o) => (
                                    <MenuRadioItem key={o.value} value={o.value} label={o.label}>
                                      {o.label}
                                    </MenuRadioItem>
                                  ))}
                                </MenuRadioGroup>
                              </MenuGroup>
                            </MenuContent>
                          </Menu>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
