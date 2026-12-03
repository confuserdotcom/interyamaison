"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider } from "@astryxdesign/core/Link";
import { LayerProvider } from "@astryxdesign/core/Layer";
import { interyaTheme } from "@/lib/admin/astryx/built/interya";
import type { Theme as AdminTheme } from "@/lib/admin/theme";

/**
 * Astryx context for every admin page: the Interya theme, in the mode the profile chose
 * (cookie adm-theme), and next/link for every Astryx link so moving between pages stays
 * client-side. LayerProvider hosts toasts and overlays; toasts sit at the bottom, near the
 * thumb and the action that caused them.
 */
export function AdminProviders({ mode, children }: { mode: AdminTheme; children: ReactNode }) {
  return (
    <Theme theme={interyaTheme} mode={mode}>
      <LinkProvider component={Link}>
        <LayerProvider>{children}</LayerProvider>
      </LinkProvider>
    </Theme>
  );
}
