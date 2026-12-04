"use client";
import { useEffect } from "react";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * j / k (or arrows while a row has focus) move between the rows of the page's data table;
 * Enter follows the row's main link (native on a focused link). docs/ADMIN-DESIGN.md §4.
 */
export function TableKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      // a table's rows, or a DataList's (the Inbox)
      const links = [...document.querySelectorAll<HTMLAnchorElement>("table.dt tbody a.dt-main, [data-list] a.dt-main")].filter((a) => a.offsetParent);
      if (!links.length) return;
      const i = links.indexOf(document.activeElement as HTMLAnchorElement);
      const down = e.key === "j" || (e.key === "ArrowDown" && i >= 0);
      const up = e.key === "k" || (e.key === "ArrowUp" && i >= 0);
      if (!down && !up) return;
      e.preventDefault();
      const next = links[Math.max(0, Math.min(links.length - 1, i < 0 ? 0 : i + (down ? 1 : -1)))];
      next.focus();
      next.closest("tr, li")?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
