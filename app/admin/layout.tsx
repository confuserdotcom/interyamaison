import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { THEME_COOKIE, parseTheme } from "@/lib/admin/theme";
import { adminFontVars } from "@/lib/fonts";
import { AdminProviders } from "./Providers";
import "./astryx.css"; // first: it declares the cascade layer order (ADR 0004)
import "./tokens.css";
import "./admin.css";

export const metadata: Metadata = { title: { default: "Admin Interya", template: "%s · Admin Interya" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F6F6F4" }, { media: "(prefers-color-scheme: dark)", color: "#161311" }], width: "device-width", initialScale: 1 }; // token-check: allow (browser chrome colour, not CSS)
export const dynamic = "force-dynamic";

export default async function AdminRoot({ children }: { children: ReactNode }) {
  // a forced theme is on <html> from the first byte, so the page never flashes the other one
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html lang="fr" className={adminFontVars} data-theme={theme === "system" ? undefined : theme}>
      <body className="adm">
        <AdminProviders mode={theme}>{children}</AdminProviders>
      </body>
    </html>
  );
}
