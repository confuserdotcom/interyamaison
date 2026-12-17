"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, type MouseEvent, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/admin/cn";
import { useKitLang } from "@/lib/admin/lang-context";
import { RECORD, SPLIT, type SplitKind, recordNumber, withRecord } from "@/lib/admin/split";
import { type KitLang, kitText } from "./strings";
import { toast } from "./toast";
import { typing } from "./useListKeys";

const WIDE = "(min-width: 1280px)";
const ROW = "a.dt-main";
/** holding j flies over rows; the pane only loads the one it stops on */
const SETTLE_MS = 180;

type Split = {
  /** the record open beside the list */
  current: string | null;
  /** inside the pane (the record), not the list */
  pane: boolean;
  close: () => void;
  /** the record's own page */
  full: string;
  /** the main action is done: say it, and open the next row */
  advance: (said: string) => void;
};
const Ctx = createContext<Split | null>(null);
/** null outside a split view; `pane` tells the record from the list */
export const useSplit = () => useContext(Ctx);
/** the list is the narrow one, beside an open record: show what a phone shows */
export const useNarrowList = () => { const s = useContext(Ctx); return !!s && !s.pane && s.current !== null; };
/** inside the pane; a record's own page gets null */
export const usePane = () => { const s = useContext(Ctx); return s?.pane ? s : null; };

/**
 * A list and the record it opens, side by side from a 1280 px window (spec D5, D9; CON-185).
 * The list keeps its place; the address holds the open record, so a link or a reload lands on it.
 *
 * - A click opens a row beside the list. j / k (or the arrows) do too, once they settle. Enter,
 *   Ctrl+click and a middle click still open the record's own page.
 * - Escape closes, and the row takes the focus back. Opening gives it to the record's name.
 * - Narrower than 1280 px there is no pane: rows open their page, and a link to a split view does too.
 * - `kind` says which rows the pane can show; the others (a web order, a review) open their page.
 */
export function SplitView({ kind, list, record, lang: forcedLang }: {
  kind: SplitKind;
  list: ReactNode;
  /** the open record, made by the server from `?fiche=`; null when none is */
  record: ReactNode;
  lang?: KitLang;
}) {
  const { path, number: pattern } = SPLIT[kind];
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  const router = useRouter();
  const here = usePathname();
  const search = useSearchParams().toString();
  const asked = new URLSearchParams(search).get(RECORD);
  const current = asked && pattern.test(asked) ? asked : null;
  const [loading, start] = useTransition();
  const listBox = useRef<HTMLElement>(null);
  const paneBox = useRef<HTMLElement>(null);
  // a row the pane cannot show has the keyboard: say so instead of leaving another record on screen
  const [away, setAway] = useState<string | null>(null);

  const rows = useCallback(() => [...(listBox.current?.querySelectorAll<HTMLAnchorElement>(ROW) ?? [])].filter((a) => a.offsetParent), []);
  const rowOf = useCallback((n: string) => rows().find((a) => recordNumber(a.getAttribute("href"), pattern) === n), [rows, pattern]);

  const open = useCallback((number: string | null) => {
    setAway(null);
    const to = `${here}${withRecord(search, number)}`;
    // Back closes the pane; it does not walk through every row that was looked at
    start(() => (current === null && number !== null ? router.push(to, { scroll: false }) : router.replace(to, { scroll: false })));
  }, [here, search, current, router]);

  const close = useCallback(() => {
    if (current) rowOf(current)?.focus();
    open(null);
  }, [current, rowOf, open]);

  const advance = useCallback((said: string) => {
    if (!current) return;
    const all = rows().map((a) => recordNumber(a.getAttribute("href"), pattern));
    const at = all.indexOf(current);
    const next = all.slice(at + 1).find((n) => n !== null) ?? null;
    const see = { label: t.see, onAction: () => open(current) };
    toast(next ? said : `${said} · ${t.endOfList}`, { action: see });
    open(next);
  }, [current, rows, pattern, open, t]);

  // narrower than the split: the link's record on its own page
  useEffect(() => {
    if (!current) return;
    const wide = window.matchMedia(WIDE);
    const leave = () => { if (!wide.matches) router.replace(`${path}/${current}`); };
    leave();
    wide.addEventListener("change", leave);
    return () => wide.removeEventListener("change", leave);
  }, [current, path, router]);

  // the record is there: its name takes the focus, its row comes in sight. Not on a first load:
  // a page that opens does not move the focus by itself
  const shown = useRef(current);
  useEffect(() => {
    // opened by a link: the row may be far down the list. Only the list scrolls, not the page
    const first = shown.current;
    const row = first && rowOf(first)?.closest<HTMLElement>("tr, li");
    const box = listBox.current;
    if (row && box) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
  }, [rowOf]);
  useEffect(() => {
    if (loading || shown.current === current) return;
    shown.current = current;
    if (!current) return;
    rowOf(current)?.closest("tr, li")?.scrollIntoView({ block: "nearest" });
    window.scrollTo({ top: 0 });
    paneBox.current?.querySelector<HTMLElement>("[data-record-title]")?.focus({ preventScroll: true });
  }, [current, loading, rowOf]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let moved = false;
    // the list keys (useListKeys) move the focus; this only remembers that a key did it, not Tab
    const before = (e: KeyboardEvent) => { moved = !typing(e.target) && ["j", "k", "ArrowDown", "ArrowUp"].includes(e.key); };
    const focused = (e: FocusEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>(ROW);
      if (!a || !moved || !window.matchMedia(WIDE).matches) return;
      moved = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const n = recordNumber(a.getAttribute("href"), pattern);
        if (n === null) { if (current) setAway(a.getAttribute("href")); } else if (n !== current) open(n); else setAway(null);
      }, SETTLE_MS);
    };
    const escape = (e: KeyboardEvent) => {
      // a menu, a dialog or a field answers Escape first
      if (e.key !== "Escape" || e.defaultPrevented || !current || typing(e.target) || document.querySelector("[role=dialog], [role=alertdialog], [role=menu]")?.checkVisibility()) return;
      close();
    };
    const box = listBox.current;
    window.addEventListener("keydown", before, true);
    box?.addEventListener("focusin", focused);
    window.addEventListener("keydown", escape);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", before, true);
      box?.removeEventListener("focusin", focused);
      window.removeEventListener("keydown", escape);
    };
  }, [current, pattern, open, close]);

  const onClick = (e: MouseEvent) => {
    // detail 0 is Enter (or a screen reader's press): that opens the page, like a modified click
    if (e.detail === 0 || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !window.matchMedia(WIDE).matches) return;
    const n = recordNumber((e.target as Element).closest?.(ROW)?.getAttribute("href"), pattern);
    if (n === null) return;
    e.preventDefault(); // next/link leaves a prevented click alone
    if (n !== current) open(n);
  };

  const value = useMemo(() => ({ current, close, full: `${path}/${current}`, advance }), [current, close, path, advance]);
  const inList = useMemo(() => ({ ...value, pane: false }), [value]);
  const inPane = useMemo(() => ({ ...value, pane: true }), [value]);

  return (
    <div className={cn(current && "xl:grid xl:grid-cols-[26rem_minmax(0,1fr)] xl:items-start xl:gap-6")} data-split={current ?? ""}>
      <section
        ref={listBox} aria-label={t.list} onClickCapture={onClick} data-split-list
        className={cn("min-w-0", current && "xl:sticky xl:top-[calc(var(--_app-shell-header-height,0px)+1rem)] xl:max-h-[calc(100dvh-var(--_app-shell-header-height,0px)-2rem)] xl:overflow-y-auto xl:pr-1")}
      >
        <Ctx value={inList}>{list}</Ctx>
      </section>
      {current && (
        <section ref={paneBox} aria-label={t.record} aria-busy={loading} className="hidden min-w-0 xl:block" data-split-pane>
          {away ? (
            <div className="flex flex-col items-start gap-3 rounded-[var(--radius-container)] border border-[var(--color-border)] p-6 text-sm" data-split-away>
              <p>{t.ownPage}</p>
              <Link href={away} className="font-medium underline underline-offset-4">{t.openPage}</Link>
            </div>
          ) : loading ? <PaneSkeleton label={t.loading} /> : <Ctx value={inPane}>{record}</Ctx>}
        </section>
      )}
    </div>
  );
}

function PaneSkeleton({ label }: { label: string }) {
  const bar = "rounded-[var(--radius-element)] bg-[var(--color-background-muted)] motion-safe:animate-pulse";
  return (
    <div className="flex flex-col gap-4" role="status" data-split-loading>
      <span className="sr-only">{label}</span>
      <div className={cn(bar, "h-5 w-28")} />
      <div className={cn(bar, "h-9 w-2/3")} />
      <div className={cn(bar, "h-32 w-full")} />
      <div className={cn(bar, "h-72 w-full")} />
    </div>
  );
}
