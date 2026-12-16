import { adminLang, adminT } from "@/lib/admin/lang-server";
import { Bell, ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { accountFor, moreFor, primaryFor } from "@/lib/admin/nav";
import { requireCan } from "@/lib/auth/session";
import { ICONS } from "../icons";
import { signOut } from "../signout/actions";
import { ThemeSwitch } from "../ThemeSwitch";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Menu") };
}

/**
 * Every place the person can use, grouped as in the sidebar, then the account menu's pages (SAV,
 * Journal, Réglages; ADR 0021). Old "Plus" links and bookmarks land here.
 */
export default async function MenuPage() {
  const t = await adminT();
  const lang = await adminLang();
  const me = await requireCan("team");
  const word = (i: { label: string; en: string }) => (lang === "en" ? i.en : i.label);
  const more = accountFor(me.role);
  const groups = [
    { label: null as string | null, items: primaryFor(me.role) },
    ...moreFor(me.role).map((g) => ({ label: word(g), items: g.items })),
    ...(more.length ? [{ label: t("Autres pages"), items: more }] : []),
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
            {g.items.map((i) => {
              const I = ICONS[i.icon];
              return (
                <li key={i.href}>
                  <Link className="row-link" href={i.href} data-menu-link={i.href}>
                    <I aria-hidden="true" strokeWidth={1.75} />
                    <span>{word(i)}</span>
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
