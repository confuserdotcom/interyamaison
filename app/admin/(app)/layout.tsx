import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { UI_COOKIE, parseUi } from "@/lib/admin/ui-cookie";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AgentBridge } from "./AgentBridge";
import { CommandK } from "./CommandK";
import { Shell } from "./Shell";

export const metadata = { manifest: "/admin-manifest.webmanifest", appleWebApp: { capable: true, title: "Interya", statusBarStyle: "default" as const } };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireCan("team");
  // the folded rail and sections (ADR 0007): read here so the first paint already has them
  const ui = parseUi((await cookies()).get(UI_COOKIE)?.value);
  // requests nobody has answered yet: the badge on the Inbox
  const { count } = await (await supabaseServer()).from("requests").select("id", { count: "exact", head: true })
    .eq("status", "new").is("first_reply_at", null);
  return (
    <>
      <Shell name={me.name} role={me.role} unanswered={count ?? 0} ui={ui}>{children}</Shell>
      <CommandK role={me.role} />
      <AgentBridge />
    </>
  );
}
