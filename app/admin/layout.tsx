import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { adminFontVars } from "@/lib/fonts";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Admin Interya", template: "%s · Admin Interya" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#2B211C", width: "device-width", initialScale: 1 };
export const dynamic = "force-dynamic";

export default function AdminRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={adminFontVars}>
      <body className="adm">{children}</body>
    </html>
  );
}
