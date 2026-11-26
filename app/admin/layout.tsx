import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { adminFontVars } from "@/lib/fonts";
import "./tokens.css";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Admin Interya", template: "%s · Admin Interya" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F6F6F4" }, { media: "(prefers-color-scheme: dark)", color: "#161311" }], width: "device-width", initialScale: 1 }; // token-check: allow (browser chrome colour, not CSS)
export const dynamic = "force-dynamic";

export default function AdminRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={adminFontVars}>
      <body className="adm">{children}</body>
    </html>
  );
}
