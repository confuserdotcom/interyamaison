"use client";
import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/auth/access";
import { currentHref, groupsFor, phoneBarFor } from "@/lib/admin/nav";
import { ICONS } from "./icons";
import { signOut } from "./signout/actions";

const ROLE: Record<Role, string> = { manager: "Gérant", staff: "Atelier" };

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return <span className="badge" data-unanswered={n}>{n > 99 ? "99+" : n}</span>;
}

/** desk: the sidebar, grouped by job (D23). phone: five slots shaped by role, "Plus" opens /admin/menu */
export function Nav({ name, role, unanswered = 0 }: { name: string; role: Role; unanswered?: number }) {
  const path = usePathname();
  const groups = groupsFor(role);
  const bar = phoneBarFor(role);
  const here = currentHref(path, [...groups.flatMap((g) => g.items), ...bar]);
  const unread = (href: string) => (href === "/admin/requests" && unanswered > 0 ? <span className="sr-only">, {unanswered} sans réponse</span> : null);

  return (
    <>
      <nav className="nav nav-side" aria-label="Admin">
        <p className="nav-brand wordmark">Interya</p>
        <div className="nav-groups">
          {groups.map((g, gi) => (
            <div key={gi} className="nav-group" role={g.label ? "group" : undefined} aria-labelledby={g.label ? `nav-g-${gi}` : undefined}>
              {g.label && <p className="nav-group-label" id={`nav-g-${gi}`}>{g.label}</p>}
              <ul>
                {g.items.map(({ href, label, icon }) => {
                  const I = ICONS[icon];
                  return (
                    <li key={href}>
                      <Link href={href} aria-current={here === href ? "page" : undefined}>
                        <span className="nav-icon"><I aria-hidden="true" strokeWidth={1.75} />{href === "/admin/requests" && <Badge n={unanswered} />}</span>
                        <span>{label}{unread(href)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <form action={signOut} className="nav-me">
          <span className="who">
            <strong>{name}</strong>
            <span className="meta">{ROLE[role]}</span>
          </span>
          <Link className="btn btn-quiet btn-small" href="/admin/notifications" aria-current={path === "/admin/notifications" ? "page" : undefined} data-notif-link-desk>
            <Bell aria-hidden="true" strokeWidth={1.75} />
            Notifications
          </Link>
          <button className="btn btn-quiet btn-small">
            <LogOut aria-hidden="true" strokeWidth={1.75} />
            Se déconnecter
          </button>
        </form>
      </nav>
      <nav className="nav nav-bar" aria-label="Admin, raccourcis">
        <ul>
          {bar.map(({ href, label, icon }) => {
            const I = ICONS[icon];
            const cur = here === href || (href === "/admin/menu" && !bar.some((b) => b.href === here));
            return (
              <li key={href}>
                <Link href={href} aria-current={cur ? "page" : undefined}>
                  <span className="nav-icon"><I aria-hidden="true" strokeWidth={1.75} />{href === "/admin/requests" && <Badge n={unanswered} />}</span>
                  <span>{label}{unread(href)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
