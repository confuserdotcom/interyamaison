import type { ReactNode } from "react";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { AgentBridge } from "./AgentBridge";
import { CommandK } from "./CommandK";
import { Shell } from "./Shell";

export const metadata = { manifest: "/admin-manifest.webmanifest", appleWebApp: { capable: true, title: "Interya", statusBarStyle: "default" as const } };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireCan("team");
  // requests nobody has answered yet: the badge on the Inbox
  const { count } = await (await supabaseServer()).from("requests").select("id", { count: "exact", head: true })
    .eq("status", "new").is("first_reply_at", null);
  return (
    <>
      <Shell name={me.name} role={me.role} unanswered={count ?? 0}>{children}</Shell>
      <CommandK role={me.role} />
      <AgentBridge />
    </>
  );
}
