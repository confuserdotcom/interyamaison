"use client";
import { Bell, LogOut, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { ROLE_LABEL, type Role } from "@/lib/admin/permissions/matrix";
import {
  MENU,
  currentHref,
  moreFor,
  phoneBarFor,
  placesFor,
  primaryFor,
  type NavItem,
} from "@/lib/admin/nav";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/admin/ui/menu";
import type { Theme } from "@/lib/admin/theme";
import { useThemeChoice } from "../Providers";
import { ICONS } from "./icons";
import { openPalette } from "./CommandK";
import { signOut } from "./signout/actions";
import { THEME_CHOICES } from "./ThemeSwitch";

const INBOX = "/admin/requests";

/** the unanswered count, said to a screen reader as part of the link and shown as a badge */
function Unanswered({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span data-unanswered={n}>
      <Badge variant="error" label={n > 99 ? "99+" : String(n)} />
      <span className="sr-only">, {n} sans réponse</span>
    </span>
  );
}

function Item({
  item,
  here,
  unanswered,
}: {
  item: NavItem;
  here: string | null;
  unanswered: number;
}) {
  const I = ICONS[item.icon];
  return (
    <SideNavItem
      label={item.label}
      href={item.href}
      icon={<I aria-hidden="true" strokeWidth={1.75} size={18} />}
      selectedIcon={<I aria-hidden="true" strokeWidth={2.25} size={18} />}
      isSelected={here === item.href}
      endContent={
        item.href === INBOX ? <Unanswered n={unanswered} /> : undefined
      }
    />
  );
}

function UserMenu({ name, role }: { name: string; role: Role }) {
  const { theme, setTheme } = useThemeChoice();
  // a UI SDK menu (ADR 0005): arrows, typeahead and Esc built in; a sheet on a phone
  return (
    <Menu>
      <MenuTrigger
        className="flex min-h-11 min-w-11 items-center justify-center rounded-full md:min-h-9 md:min-w-9"
        aria-label={`${name}, ${ROLE_LABEL[role]} : menu du compte`}
        data-user-menu
      >
        <Avatar name={name} size="sm" tooltip={false} />
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        <div className="px-2.5 pt-2 pb-1">
          <p className="text-sm font-semibold">{name}</p>
          <p className="text-xs text-[var(--color-text-secondary)]">{ROLE_LABEL[role]}</p>
        </div>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Thème</MenuGroupLabel>
          <MenuRadioGroup<Theme> name="Thème" value={theme} onValueChange={(v) => v && setTheme(v)}>
            {THEME_CHOICES.map(({ v, label, I }) => (
              <MenuRadioItem key={v} value={v} label={label} closeOnSelect={false} data-theme-choice={v}>
                <I aria-hidden="true" strokeWidth={1.75} size={16} />
                {label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        {/* ends the person's session: an agent may not press it (data-agent-confirm) */}
        <MenuItem value="signout" label="Se déconnecter" onSelect={() => void signOut()} data-agent-confirm data-signout>
          <LogOut aria-hidden="true" strokeWidth={1.75} size={16} />
          Se déconnecter
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/**
 * The admin frame (spec §7). Desk: a sidebar with the role's four primary places, then every
 * other place grouped by job; a top bar with search, notifications and the account menu
 * (theme, sign-out: nowhere else). Phone: the same top bar, and a bottom bar with the four
 * primaries and "Plus", which opens the full sidebar as a drawer.
 */
export function Shell({
  name,
  role,
  unanswered,
  children,
  nav,
}: {
  name: string;
  role: Role;
  unanswered: number;
  children: ReactNode;
  /** CON-72 previews only: try a new sidebar inside the real frame */
  nav?: ReactNode;
}) {
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const here = currentHref(path, placesFor(role));
  const primary = primaryFor(role);
  const more = moreFor(role);
  const bar = phoneBarFor(role);
  // a page change closes the drawer (the link inside it was the reason it was open). Done while
  // rendering, not in an effect, so the new page never paints once with the drawer still open.
  const [seen, setSeen] = useState(path);
  if (seen !== path) {
    setSeen(path);
    setDrawer(false);
  }

  const sideNav = nav ?? (
    <SideNav
      aria-label="Admin"
      collapsible={{
        defaultIsCollapsed: false,
        hasButton: true,
        buttonLabel: "Replier le menu",
      }}
      data-nav="side"
    >
      <SideNavSection title="Principal" isHeaderHidden>
        {primary.map((i) => (
          <Item key={i.href} item={i} here={here} unanswered={unanswered} />
        ))}
      </SideNavSection>
      {more.map((g) => (
        <SideNavSection key={g.label} title={g.label}>
          {g.items.map((i) => (
            <Item key={i.href} item={i} here={here} unanswered={unanswered} />
          ))}
        </SideNavSection>
      ))}
    </SideNav>
  );

  const topNav = (
    <TopNav
      label="Barre du haut"
      heading={<TopNavHeading heading="Interya" headingHref="/admin" />}
      endContent={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openPalette}
            className="hidden h-8 min-w-56 items-center gap-2 rounded-md border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] px-2.5 text-sm transition-colors md:flex"
            data-search-open
          >
            <Search aria-hidden="true" strokeWidth={1.75} size={16} />
            <span className="flex-1 text-left">Rechercher…</span>
            <Kbd keys="mod+k" />
          </button>
          <span className="md:hidden">
            <IconButton
              variant="ghost"
              label="Rechercher"
              icon={<Search aria-hidden="true" strokeWidth={1.75} size={18} />}
              onClick={openPalette}
              data-search-open
            />
          </span>
          <IconButton
            variant="ghost"
            label="Notifications"
            href="/admin/notifications"
            as={Link}
            icon={<Bell aria-hidden="true" strokeWidth={1.75} size={18} />}
            data-notif-link
          />
          <UserMenu name={name} role={role} />
        </div>
      }
    />
  );

  return (
    <>
      <AppShell
        height="auto"
        variant="section"
        contentPadding={0}
        topNav={topNav}
        sideNav={sideNav}
        mobileNav={{
          hasToggle: false,
          isOpen: drawer,
          onOpenChange: setDrawer,
          breakpoint: "md",
        }}
      >
        {/* .page is a grid (admin.css): without minmax(0, 1fr) a wide child (a scrolling strip, a
            table) widens the one column past the screen, and the shell clips it out of sight */}
        <div key={path} className="page grid-cols-[minmax(0,1fr)] pb-24 md:pb-0" id="contenu" data-page>
          {children}
        </div>
      </AppShell>
      <nav
        aria-label="Admin, raccourcis"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--color-border)] bg-[var(--color-background-surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
        data-nav="bar"
      >
        <ul className="grid grid-cols-5">
          {bar.map((item) => {
            const I = ICONS[item.icon];
            const isMenu = item.href === MENU.href;
            const cur = isMenu
              ? drawer || (here !== null && !bar.some((b) => b.href === here))
              : here === item.href && !drawer;
            const inner = (
              <>
                <span className="relative">
                  <I
                    aria-hidden="true"
                    strokeWidth={cur ? 2.25 : 1.75}
                    size={22}
                  />
                  {item.href === INBOX && unanswered > 0 && (
                    <span
                      className="absolute -top-1.5 left-3.5 min-w-4 rounded-full bg-[var(--color-error)] px-1 text-[10px] leading-4 font-semibold text-[var(--color-on-error)]"
                      data-unanswered={unanswered}
                    >
                      {unanswered > 99 ? "99+" : unanswered}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-[11px] leading-tight">
                  {item.href === INBOX ? "Boîte" : item.label}
                  {item.href === INBOX && unanswered > 0 && (
                    <span className="sr-only">, {unanswered} sans réponse</span>
                  )}
                </span>
              </>
            );
            const cls = `flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 transition-colors active:scale-95 ${cur ? "text-[var(--color-text-primary)] font-semibold" : "text-[var(--color-text-secondary)]"}`;
            return (
              <li key={item.href}>
                {isMenu ? (
                  <button
                    type="button"
                    className={cls}
                    aria-expanded={drawer}
                    aria-haspopup="dialog"
                    onClick={() => setDrawer(true)}
                    data-nav-more
                  >
                    {inner}
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    className={cls}
                    aria-current={cur ? "page" : undefined}
                  >
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
