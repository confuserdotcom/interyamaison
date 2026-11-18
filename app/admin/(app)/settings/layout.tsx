import type { ReactNode } from "react";
import { requireManager } from "@/lib/auth/session";
import { SubNav } from "./SubNav";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireManager();
  return (
    <>
      <header className="page-head">
        <h1>Réglages</h1>
      </header>
      <SubNav />
      {children}
    </>
  );
}
