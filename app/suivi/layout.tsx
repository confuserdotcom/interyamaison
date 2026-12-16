import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontVars } from "@/lib/fonts";
import "../globals.css";
import "../client.css";
import "../track-steps.css";
import "./suivi.css";

// a page reached by a private link: never indexed, and no analytics, which would carry the link away
export const metadata: Metadata = { title: "Votre suivi — Interya", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2eee6" };
export const dynamic = "force-dynamic";

export default function TrackRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
