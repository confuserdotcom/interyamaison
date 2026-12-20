import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { LANG_COOKIE, parseLang, pickLang } from "@/lib/admin/lang";
import { THEME_COOKIE, parseTheme } from "@/lib/admin/theme";
import { AdminProviders } from "./Providers";
import "./astryx.css"; // first: it declares the cascade layer order (ADR 0004)
import "./tokens.css";
import "./motion.css";

export const metadata: Metadata = { title: { default: "Admin Interya", template: "%s · Admin Interya" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f7f7" }, { media: "(prefers-color-scheme: dark)", color: "#111111" }], width: "device-width", initialScale: 1 }; // token-check: allow (browser chrome colour, not CSS)
export const dynamic = "force-dynamic";

export default async function AdminRoot({ children }: { children: ReactNode }) {
  // a forced theme is on <html> from the first byte, so the page never flashes the other one
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  // this device's language (CON-97); the app layout corrects it if the person chose otherwise elsewhere
  const lang = pickLang(null, parseLang(jar.get(LANG_COOKIE)?.value));
  return (
    <html lang={lang} data-theme={theme === "system" ? undefined : theme}>
      <body className="adm">
        <AdminProviders mode={theme} lang={lang}>{children}</AdminProviders>
      </body>
    </html>
  );
}
