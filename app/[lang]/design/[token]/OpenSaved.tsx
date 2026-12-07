"use client";
import { useEffect } from "react";
import { OPEN_KEY } from "@/lib/design/mine";

/**
 * Notes the opened link for this tab (sessionStorage, never the address), then goes to the
 * studio. The studio reads it to save over this link if this browser made it (CON-60).
 * Without script, the link still opens the design.
 */
export function OpenSaved({ token, address, href, label }: { token: string; address: string; href: string; label: string }) {
  useEffect(() => {
    try { sessionStorage.setItem(OPEN_KEY, JSON.stringify({ token, address })); } catch { /* private mode: the design still opens */ }
    window.location.replace(href);
  }, [token, address, href]);
  return <main className="container" style={{ padding: "4rem 1rem" }}><a className="link" href={href}>{label}</a></main>;
}
