"use client";
import { useEffect, useLayoutEffect } from "react";
import { inDoor, leaveTo } from "@/lib/door";

/**
 * When the studio opens inside another page (the admin's "Régler en 3D" sheet, CON-137) it is a
 * tool there, not a shop page: this marks the document so galerie.css hides the shop's menu,
 * banner and footer. Opened on its own, nothing changes.
 * In the home page's window (lib/door.ts) it also learns whether the visitor has come in, and a link
 * to another page takes the whole tab there.
 */
export function Framed() {
  useEffect(() => {
    if (window.self === window.top) return;
    const root = document.documentElement;
    root.dataset.framed = "";
    return () => { delete root.dataset.framed; };
  }, []);
  useLayoutEffect(() => {
    if (!inDoor()) return;
    const root = document.documentElement;
    root.dataset.door ??= (window.frameElement as HTMLElement | null)?.dataset.door ?? "shut";
    const out = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey || (a.pathname === location.pathname && a.origin === location.origin)) return;
      e.preventDefault(); e.stopPropagation();
      leaveTo(a.href);
    };
    document.addEventListener("click", out, true);
    return () => document.removeEventListener("click", out, true);
  }, []);
  return null;
}
