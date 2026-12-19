import { adminT } from "@/lib/admin/lang-server";
import Link from "next/link";
import { quietLook } from "@/components/admin/ui";
import { afterFilter, decodeCursor, pageOf } from "@/lib/admin/paging/cursor";
import { requireCan } from "@/lib/auth/session";
import { usesCode } from "@/lib/admin/permissions/matrix";
import { codesSetUp, teamLogins } from "@/lib/server/privileged/team";
import { supabaseServer } from "@/lib/supabase/server";
import { UsersPanel } from "./UsersPanel";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Équipe") };
}

const PAGE = 50;

/** the team, newest first (a fresh invitation is on top), 50 at a time (D6) */
export default async function Users({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const t = await adminT();
  const me = await requireCan("users.manage");
  const { after } = await searchParams;
  const cur = decodeCursor(after);
  let q = (await supabaseServer()).from("profiles").select("id, full_name, role, active, version, created_at");
  if (cur) q = q.or(afterFilter("created_at", cur, "desc"));
  const { data } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE + 1);
  const page = pageOf(data ?? [], PAGE, (p) => ({ v: p.created_at, id: p.id }));
  const [logins, codes] = await Promise.all([teamLogins(), codesSetUp(page.rows.filter((p) => usesCode(p.role)).map((p) => p.id))]);
  return (
    <>
      <UsersPanel
        me={me.id}
        people={page.rows.map((p) => {
          const u = logins.get(p.id);
          // invited and never logged in: the link has not been used yet
          return { id: p.id, full_name: p.full_name, role: p.role, active: p.active, version: p.version, email: u?.email ?? "", pending: !u?.used,
            // the 6-digit code: only for the roles that sign in with one (CON-312)
            code: usesCode(p.role) ? (codes.get(p.id) ? "set" : "missing") : null };
        })}
      />
      {(cur || page.next) && (
        <p className="flex flex-wrap gap-2">
          {cur && <Link className={quietLook} href="/admin/settings/users">{t("Début de la liste")}</Link>}
          {page.next && <Link className={quietLook} href={`/admin/settings/users?after=${page.next}`} data-users-next>{t("Suivants")}</Link>}
        </p>
      )}
    </>
  );
}
