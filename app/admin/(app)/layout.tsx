import type { ReactNode } from "react";
import { requireManager, requireStaff } from "@/lib/auth/session";
import { Nav } from "./Nav";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireStaff();
  // a manager always works with the two-step login done, on every page
  if (me.role === "manager") await requireManager();
  return (
    <div className="shell">
      <header className="topbar">
        <p className="wordmark">Interya</p>
        <span className="meta">{me.name}</span>
      </header>
      <Nav name={me.name} role={me.role} />
      <main className="page" id="contenu">{children}</main>
    </div>
  );
}
