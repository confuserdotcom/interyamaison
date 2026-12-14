"use client";
import { useEffect } from "react";

/**
 * When the studio opens inside another page (the admin's "Régler en 3D" sheet, CON-137) it is a
 * tool there, not a shop page: this marks the document so galerie.css hides the shop's menu,
 * banner and footer. Opened on its own, nothing changes.
 */
export function Framed() {
  useEffect(() => {
    if (window.self === window.top) return;
    const root = document.documentElement;
    root.dataset.framed = "";
    return () => { delete root.dataset.framed; };
  }, []);
  return null;
}
