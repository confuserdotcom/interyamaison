import type { ReactNode } from "react";
import { requireManager } from "@/lib/auth/session";
import { SettingsTitle, SubNav } from "./SubNav";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireManager();
  return (
    <>
      <header className="page-head">
        <SettingsTitle />
      </header>
      <SubNav />
      {children}
    </>
  );
}
