"use client";
import { useEffect } from "react";
import { CHORD_MS, readKey } from "@/lib/admin/keys";

/** the event that opens the shortcut sheet (app/admin/(app)/Keys.tsx listens for it) */
export const KEYS_EVENT = "adm:keys";

/** opens the shortcut sheet from anywhere: the palette's "Raccourcis clavier", the ListToolbar hint */
export function openKeys() {
  window.dispatchEvent(new Event(KEYS_EVENT));
}

/** when "g" was last pressed; set by the admin's global keys, read here so "g k" never moves a row */
export const chord = { at: 0 };

export const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** a table's rows, or a DataList's (the Inbox); hidden copies (the phone cards on a desk) are skipped */
const ROWS = "table.dt tbody a.dt-main, [data-list] a.dt-main";

/**
 * The list keys, the same on every list (CON-93, lib/admin/keys.ts): j / k (or the arrows once a
 * row has focus) move between rows, Enter opens one (native on a focused link), x ticks the row's
 * checkbox where the list has one, Escape lets go of the row, or of a search box once it is empty.
 * Call it once on a page that lists things.
 */
export function useListKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const inField = typing(e.target);
      const live = Date.now() - chord.at < CHORD_MS;
      let a = readKey({ key: e.key, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, typing: inField }, live);
      const links = [...document.querySelectorAll<HTMLAnchorElement>(ROWS)].filter((l) => l.offsetParent);
      const focused = links.indexOf(document.activeElement as HTMLAnchorElement);
      // beside an open record the keyboard is in the record: go on from its row, not from the top
      const i = focused >= 0 ? focused : links.findIndex((l) => l.getAttribute("aria-current") === "true");
      // the arrows move too, but only once a row has focus, so they still scroll the page otherwise
      if (!a && !inField && focused >= 0 && !live && (e.key === "ArrowDown" || e.key === "ArrowUp")) a = { kind: e.key === "ArrowDown" ? "next" : "prev" };
      if (!a) return;
      if (a.kind === "clear") {
        const el = document.activeElement as HTMLElement | null;
        // a search box clears itself on the first Escape; the next one lets go of it
        if (inField && el instanceof HTMLInputElement && el.value) return;
        if (el && el !== document.body && (inField || focused >= 0)) el.blur();
        return;
      }
      if (a.kind === "select") {
        const box = links[i]?.closest("tr, li")?.querySelector<HTMLInputElement>('input[type="checkbox"]');
        if (!box) return;
        e.preventDefault();
        // Shift+x ticks the range up to this row, as Shift+click does (lists that use useSelection)
        box.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: e.shiftKey }));
        return;
      }
      if (a.kind !== "next" && a.kind !== "prev") return;
      if (!links.length) return;
      e.preventDefault();
      const step = a.kind === "next" ? 1 : -1;
      const next = links[Math.max(0, Math.min(links.length - 1, i < 0 ? 0 : i + step))];
      next.focus();
      next.closest("tr, li")?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
