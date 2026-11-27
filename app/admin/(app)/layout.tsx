import { Bell } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { THEME_COOKIE, parseTheme } from "@/lib/admin/theme";
import { requireManager, requireStaff } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { CommandK } from "./CommandK";
import { Nav } from "./Nav";

export const metadata = { manifest: "/admin-manifest.webmanifest", appleWebApp: { capable: true, title: "Interya", statusBarStyle: "default" as const } };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireStaff();
  // a manager always works with the two-step login done, on every page
  if (me.role === "manager") await requireManager();
  // requests nobody has answered yet: the badge on "Demandes"
  const { count } = await (await supabaseServer()).from("requests").select("id", { count: "exact", head: true })
    .eq("status", "new").is("first_reply_at", null);
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <div className="shell">
      <header className="topbar">
        <p className="wordmark">Interya</p>
        <span className="topbar-end">
          <span className="meta">{me.name}</span>
          <Link href="/admin/notifications" className="icon-btn" aria-label="Notifications" data-notif-link>
            <Bell aria-hidden="true" strokeWidth={1.75} />
          </Link>
        </span>
      </header>
      <Nav name={me.name} role={me.role} unanswered={count ?? 0} theme={theme} />
      <main className="page" id="contenu">{children}</main>
      <CommandK role={me.role} />
    </div>
  );
}
