import { Bell, ChevronRight, LogOut } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { THEME_COOKIE, parseTheme } from "@/lib/admin/theme";
import { groupsFor } from "@/lib/admin/nav";
import { requireCan } from "@/lib/auth/session";
import { ICONS } from "../icons";
import { signOut } from "../signout/actions";
import { ThemeSwitch } from "../ThemeSwitch";

export const metadata = { title: "Menu" };

/** the phone's "Plus": every place the person can use, grouped as on the desk sidebar */
export default async function MenuPage() {
  const me = await requireCan("team");
  const groups = groupsFor(me.role);
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Menu</h1>
          <p className="meta">{me.name}</p>
        </div>
      </header>
      {groups.map((g, gi) => (
        <section key={gi} className="section" aria-labelledby={g.label ? `menu-g-${gi}` : undefined}>
          {g.label && <h2 id={`menu-g-${gi}`} className="nav-group-label">{g.label}</h2>}
          <ul className="card list menu-list">
            {g.items.map(({ href, label, icon }) => {
              const I = ICONS[icon];
              return (
                <li key={href}>
                  <Link className="row-link" href={href} data-menu-link={href}>
                    <I aria-hidden="true" strokeWidth={1.75} />
                    <span>{label}</span>
                    <ChevronRight aria-hidden="true" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section className="section" aria-labelledby="menu-theme">
        <h2 id="menu-theme" className="nav-group-label">Affichage</h2>
        <ThemeSwitch initial={theme} where="menu" />
      </section>
      <section className="section">
        <ul className="card list menu-list">
          <li>
            <Link className="row-link" href="/admin/notifications">
              <Bell aria-hidden="true" strokeWidth={1.75} />
              <span>Notifications</span>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} />
            </Link>
          </li>
          <li>
            <form action={signOut}>
              <button className="row-link">
                <LogOut aria-hidden="true" strokeWidth={1.75} />
                <span>Se déconnecter</span>
              </button>
            </form>
          </li>
        </ul>
      </section>
    </>
  );
}
