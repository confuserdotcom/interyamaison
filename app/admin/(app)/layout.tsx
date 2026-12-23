import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { LANG_COOKIE, parseLang, pickLang } from "@/lib/admin/lang";
import { parseOnboarding } from "@/lib/admin/guide";
import { parsePrefs } from "@/lib/admin/prefs";
import { UI_COOKIE, parseUi } from "@/lib/admin/ui-cookie";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { Help } from "./aide/Help";
import { assistantOpen } from "@/lib/admin/assistant/access";
import { AgentBridge } from "./AgentBridge";
import { Assistant } from "./assistant/Assistant";
import { CommandK } from "./CommandK";
import { Keys } from "./Keys";
import type { SavedView } from "./SavedViews";
import { Shell } from "./Shell";

export const metadata = { manifest: "/admin-manifest.webmanifest", appleWebApp: { capable: true, title: "Interya", statusBarStyle: "default" as const } };

export default async function AppLayout({ children }: { children: ReactNode }) {
  const me = await requireCan("team");
  // the folded rail and sections (ADR 0007): read here so the first paint already has them
  const jar = await cookies();
  const ui = parseUi(jar.get(UI_COOKIE)?.value);
  // requests nobody has answered yet: the badge on the Inbox
  const sb = await supabaseServer();
  const [{ count }, views, prefsRow, demo] = await Promise.all([
    sb.from("requests").select("id", { count: "exact", head: true }).eq("status", "new").is("first_reply_at", null),
    // saved views (CON-90): RLS returns this person's own plus the team's shared ones they may open
    sb.from("admin_views").select("id, page, name, query, shared, owner_id").order("position").order("created_at").limit(200),
    // this person's own sidebar (CON-91) and language (CON-97); RLS returns only their row.
    // "*" rather than "nav, lang": a database without the lang column yet still returns nav
    sb.from("admin_prefs").select("*").eq("user_id", me.id).maybeSingle(),
    // a practice demo with an end (CON-310 step 5): every page says so; no row, or no table yet, no banner
    sb.from("demo_run").select("ends_at").maybeSingle(),
  ]);
  const saved: SavedView[] = (views.data ?? []).map((v) => ({ id: v.id, page: v.page, name: v.name, query: v.query, shared: v.shared, mine: v.owner_id === me.id }));
  // a language chosen on another device: this one adopts it (cookie, then a redraw)
  const savedLang = parseLang(prefsRow.data?.lang);
  const adoptLang = savedLang && savedLang !== pickLang(null, parseLang(jar.get(LANG_COOKIE)?.value)) ? savedLang : null;
  const assistant = assistantOpen(me.role);
  return (
    <>
      <Shell assistant={assistant} adoptLang={adoptLang} name={me.name} role={me.role} unanswered={count ?? 0} ui={ui} saved={saved} prefs={parsePrefs(prefsRow.data?.nav)} demoEnds={demo.data?.ends_at ?? null} seen={parseOnboarding((prefsRow.data as { onboarding?: unknown } | null)?.onboarding).seen}>{children}</Shell>
      <CommandK role={me.role} />
      <Keys role={me.role} />
      <Help role={me.role} />
      {assistant && <Assistant role={me.role} />}
      <AgentBridge />
    </>
  );
}
