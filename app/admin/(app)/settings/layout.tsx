import type { ReactNode } from "react";
import { requireCan } from "@/lib/auth/session";
import { SettingsTitle, SubNav } from "./SubNav";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  await requireCan("automations", "users.manage", "company.manage");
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
