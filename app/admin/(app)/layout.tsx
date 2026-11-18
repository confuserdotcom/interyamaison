import type { ReactNode } from "react";
import { requireManager, requireStaff } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { Nav } from "./Nav";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireStaff();
  // a manager always works with the two-step login done, on every page
  if (me.role === "manager") await requireManager();
  // requests nobody has answered yet: the badge on "Demandes"
  const { count } = await (await supabaseServer()).from("requests").select("id", { count: "exact", head: true })
    .eq("status", "new").is("first_reply_at", null);
  return (
    <div className="shell">
      <header className="topbar">
        <p className="wordmark">Interya</p>
        <span className="meta">{me.name}</span>
      </header>
      <Nav name={me.name} role={me.role} unanswered={count ?? 0} />
      <main className="page" id="contenu">{children}</main>
    </div>
  );
}
