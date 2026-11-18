import { requireManager } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseService } from "@/lib/supabase/service";
import { UsersPanel } from "./UsersPanel";

export const metadata = { title: "Équipe" };

export default async function Users() {
  const me = await requireManager();
  const { data: people } = await (await supabaseServer()).from("profiles").select("id, full_name, role, active, version").order("created_at");
  const { data: auth } = await supabaseService().auth.admin.listUsers({ perPage: 1000 });
  const byId = new Map(auth.users.map((u) => [u.id, u]));
  return (
    <UsersPanel
      me={me.id}
      people={(people ?? []).map((p) => {
        const u = byId.get(p.id);
        // invited and never logged in: the link has not been used yet
        return { ...p, email: u?.email ?? "", pending: !u?.last_sign_in_at };
      })}
    />
  );
}
