import { adminT } from "@/lib/admin/lang-server";
import { Bell, ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { type NavEntry, type NavItem, isGroup, sidebarFor } from "@/lib/admin/nav";
import { requireCan } from "@/lib/auth/session";
import { ICONS } from "../icons";
import { signOut } from "../signout/actions";
import { ThemeSwitch } from "../ThemeSwitch";
import { SoundSwitch } from "../SoundSwitch";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Menu") };
}

/** every place the person can use, grouped as in the sidebar; old "Plus" links and bookmarks land here */
export default async function MenuPage() {
  const t = await adminT();
  const me = await requireCan("team");
  const en = t.lang === "en";
  const { top, rest, account } = sidebarFor(me.role);
  const pages = (l: NavEntry[]) => l.filter((e): e is NavItem => !isGroup(e));
  const groups: { label: string | null; items: NavItem[] }[] = [
    { label: null, items: [...pages(top), ...pages(rest)] },
    ...[...top, ...rest].filter(isGroup).map((g) => ({ label: en ? g.en : g.label, items: g.items })),
    ...(account.length ? [{ label: en ? "Account" : "Compte", items: account }] : []),
  ];
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{t("Menu")}</h1>
          <p className="meta">{me.name}</p>
        </div>
      </header>
      {groups.map((g, gi) => (
        <section key={gi} className="section" aria-labelledby={g.label ? `menu-g-${gi}` : undefined}>
          {g.label && <h2 id={`menu-g-${gi}`} className="nav-group-label">{g.label}</h2>}
          <ul className="card list menu-list">
            {g.items.map(({ href, label, en: enLabel, icon }) => {
              const I = ICONS[icon];
              return (
                <li key={href}>
                  <Link className="row-link" href={href} data-menu-link={href}>
                    <I aria-hidden="true" strokeWidth={1.75} />
                    <span>{en ? enLabel : label}</span>
                    <ChevronRight aria-hidden="true" strokeWidth={1.75} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section className="section" aria-labelledby="menu-theme">
        <h2 id="menu-theme" className="nav-group-label">{t("Affichage")}</h2>
        <ThemeSwitch />
        <SoundSwitch />
      </section>
      <section className="section">
        <ul className="card list menu-list">
          <li>
            <Link className="row-link" href="/admin/notifications">
              <Bell aria-hidden="true" strokeWidth={1.75} />
              <span>{t("Notifications")}</span>
              <ChevronRight aria-hidden="true" strokeWidth={1.75} />
            </Link>
          </li>
          <li>
            <form action={signOut}>
              <button className="row-link">
                <LogOut aria-hidden="true" strokeWidth={1.75} />
                <span>{t("Se déconnecter")}</span>
              </button>
            </form>
          </li>
        </ul>
      </section>
    </>
  );
}
