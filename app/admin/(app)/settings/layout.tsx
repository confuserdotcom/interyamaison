import type { ReactNode } from "react";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { SettingsTitle, SubNav } from "./SubNav";
import { SETTINGS_TABS } from "./tabs";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const me = await requireCan("automations", "users.manage", "company.manage", "invoices.write");
  const show = SETTINGS_TABS.filter((t) => t.caps.some((c) => can(me.role, c))).map((t) => t.href);
  return (
    <>
      <header className="page-head">
        <SettingsTitle />
      </header>
      <SubNav show={show} />
      {children}
    </>
  );
}
