"use client";
import { Bell, ChevronRight, CircleHelp, FlaskConical, LogOut, PanelLeft, Search, Sparkles } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Kbd } from "@astryxdesign/core/Kbd";
import { SideNav, SideNavItem, SideNavSection, useSideNavCollapse } from "@astryxdesign/core/SideNav";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { type Role, can } from "@/lib/admin/permissions/matrix";
import { formatDateTime } from "@/lib/admin/time";
import {
  MENU,
  currentHref,
  isGroup,
  phoneBarFor,
  placesFor,
  sidebarFor,
  tabsAt,
  type NavEntry,
  type NavGroup,
  type NavItem,
} from "@/lib/admin/nav";
import { DEFAULT_PREFS, type NavPrefs, applyPrefs } from "@/lib/admin/prefs";
import { resetPrefs, savePrefs } from "@/lib/admin/prefsActions";
import { type Ui, isOpen, setSection, uiCookie, withRail } from "@/lib/admin/ui-cookie";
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
import { SubNav, toast } from "@/components/admin/ui";
import type { Theme } from "@/lib/admin/theme";
import type { AdminLang } from "@/lib/admin/lang";
import { useAdminLang, useThemeChoice } from "../Providers";
import { ICONS } from "./icons";
import { NavEditor } from "./NavEditor";
import { NotificationsSheet } from "./notifications/NotificationsView";
import { openPalette } from "./CommandK";
import { toggleAssistant } from "./assistant/Assistant";
import { FirstHint } from "./aide/FirstHint";
import { openHelp } from "./aide/Help";
import { SavedViewItem, savedFor, type SavedView } from "./SavedViews";
import { signOut } from "./signout/actions";
import { LANG_CHOICES, ROLE_TEXT, SHELL_TEXT } from "./shellText";
import { THEME_CHOICES } from "./ThemeSwitch";
import { SOUND_CHOICES, type SoundChoice, useSoundChoice } from "./SoundSwitch";

const INBOX = "/admin/requests";

/** the saved views under a sidebar entry (CON-90), worked out once per address in Shell */
const SavedCtx = createContext<(href: string) => ReturnType<typeof savedFor>>(() => []);

/** the unanswered count, said to a screen reader as part of the link and shown as a badge */
function Unanswered({ n }: { n: number }) {
  const t = SHELL_TEXT[useAdminLang().lang];
  if (n <= 0) return null;
  return (
    <span data-unanswered={n}>
      <Badge variant="error" label={n > 99 ? "99+" : String(n)} />
      <span className="sr-only">{t.unanswered(n)}</span>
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
  const { lang } = useAdminLang();
  // saved views sit under their page, always open; on the folded rail an entry with children
  // would become a flyout instead of a link, so there they are left out
  const rail = useSideNavCollapse().isCollapsed;
  const views = use(SavedCtx)(item.href);
  const sub = rail ? [] : views;
  const onView = sub.some((v) => v.here);
  // the span carries the icon's light: dimmed at rest, full on hover and on the open page (shared.css, .nav-ic)
  return (
    <SideNavItem
      label={lang === "en" ? item.en : item.label}
      href={item.href}
      icon={<span className="nav-ic"><I aria-hidden="true" strokeWidth={1.75} size={18} /></span>}
      selectedIcon={<span className="nav-ic"><I aria-hidden="true" strokeWidth={2.25} size={18} /></span>}
      isSelected={here === item.href && !onView}
      endContent={
        item.href === INBOX ? <Unanswered n={unanswered} /> : undefined
      }
      collapsible={sub.length ? false : undefined}
      data-nav-key={item.key}
      data-muted={item.muted ? "" : undefined}
    >
      {sub.length ? sub.map((v) => <SavedViewItem key={v.id} view={v} lang={lang} />) : undefined}
    </SideNavItem>
  );
}

/**
 * A sidebar place made of several pages: one row, like the pages around it, that folds them
 * (150 ms, height and opacity). The group holding the current page never folds. On the folded
 * rail a group is one icon with a flyout of its entries (CON-94). In the phone drawer the same
 * groups fold the same way.
 */
function Section({
  group,
  open,
  onToggle,
  here,
  unanswered,
}: {
  group: NavGroup;
  open: boolean;
  onToggle: () => void;
  here: string | null;
  unanswered: number;
}) {
  const reduce = useReducedMotion();
  const { lang } = useAdminLang();
  const t = SHELL_TEXT[lang];
  const title = lang === "en" ? group.en : group.label;
  // the real state of this SideNav: folded on the desk rail, never in the phone drawer
  const rail = useSideNavCollapse().isCollapsed;
  const holdsHere = group.items.some((i) => i.href === here);
  const shown = open || holdsHere;
  const I = ICONS[group.icon];
  if (rail) {
    // folded rail: one icon for the whole section; hover, focus or Enter opens a flyout of its
    // entries (Astryx SideNavItem with children). It shows as selected when it holds the page.
    const ic = (w: number) => (
      <span className="nav-ic"><I aria-hidden="true" strokeWidth={w} size={18} /></span>
    );
    return (
      <SideNavSection title={title} isHeaderHidden data-section={group.key}>
        <SideNavItem label={title} icon={ic(1.75)} selectedIcon={ic(2.25)} isSelected={holdsHere} data-section-rail={group.key}>
          {group.items.map((i) => (
            <Item key={i.href} item={i} here={here} unanswered={unanswered} />
          ))}
        </SideNavItem>
      </SideNavSection>
    );
  }
  return (
    <SideNavSection title={title} isHeaderHidden data-section={group.key}>
      {/* the whole title row folds the section, not only the arrow (CON-134). The section holding
          the open page never folds: aria-disabled (not disabled) keeps it focusable so the reason
          in its title can be read. 44 px tall on the phone, 32 px on the desk. */}
      <button
        type="button"
        onClick={holdsHere ? undefined : onToggle}
        aria-expanded={shown}
        aria-disabled={holdsHere || undefined}
        aria-controls={`nav-${group.key}`}
        title={holdsHere ? t.holdsHere : shown ? t.fold(title) : t.unfold(title)}
        className="group/sec flex min-h-11 w-full items-center gap-2 rounded-[var(--radius-element)] px-2 text-left text-sm text-[var(--color-text-primary)] transition-colors duration-150 hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--color-accent)] aria-disabled:cursor-default aria-disabled:hover:bg-transparent motion-reduce:transition-none md:min-h-8"
        data-section-toggle={group.key}
      >
        <span className="nav-ic"><I aria-hidden="true" strokeWidth={1.75} size={18} /></span>
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <ChevronRight aria-hidden="true" size={14} strokeWidth={2} className={`shrink-0 opacity-60 transition-transform duration-150 group-aria-disabled/sec:opacity-30 motion-reduce:transition-none ${shown ? "rotate-90" : ""}`} />
      </button>
      <AnimatePresence initial={false}>
        {shown && (
          <motion.div
            key="entries"
            id={`nav-${group.key}`}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
            style={{ overflow: "hidden" }}
            className="ps-4"
          >
            {group.items.map((i) => (
              <Item key={i.href} item={i} here={here} unanswered={unanswered} />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </SideNavSection>
  );
}

/** the sidebar's rows in order: neighbouring pages share one list, a group is a list of its own */
function Entries({ entries, title, ui, onToggle, here, unanswered }: {
  entries: NavEntry[];
  title: string;
  ui: Ui;
  onToggle: (key: string, open: boolean) => void;
  here: string | null;
  unanswered: number;
}) {
  const runs: (NavGroup | NavItem[])[] = [];
  for (const e of entries) {
    const last = runs.at(-1);
    if (isGroup(e)) runs.push(e);
    else if (Array.isArray(last)) last.push(e);
    else runs.push([e]);
  }
  return runs.map((r) => {
    if (Array.isArray(r))
      return (
        <SideNavSection key={r[0].key} title={title} isHeaderHidden>
          {r.map((i) => <Item key={i.href} item={i} here={here} unanswered={unanswered} />)}
        </SideNavSection>
      );
    const open = isOpen(ui, r.key, !!r.open);
    return <Section key={r.key} group={r} open={open} onToggle={() => onToggle(r.key, !open)} here={here} unanswered={unanswered} />;
  });
}

function UserMenu({ name, role, places, here, onCustomise }: {
  name: string;
  role: Role;
  /** after-sales, Journal, Settings: the places kept out of the sidebar (ADR 0021) */
  places: NavItem[];
  here: string | null;
  onCustomise: () => void;
}) {
  const router = useRouter();
  const { theme, setTheme } = useThemeChoice();
  const [sound, setSound] = useSoundChoice();
  const { lang, setLang } = useAdminLang();
  const t = SHELL_TEXT[lang];
  const roleLabel = ROLE_TEXT[lang][role];
  const pickLang = async (l: AdminLang) => {
    if (l !== lang && !(await setLang(l))) toast.error(SHELL_TEXT[l].langFailed);
  };
  // a UI SDK menu (ADR 0005): arrows, typeahead and Esc built in; a sheet on a phone
  return (
    <Menu>
      <MenuTrigger
        className="flex min-h-11 min-w-11 items-center justify-center rounded-full md:min-h-9 md:min-w-9"
        aria-label={t.accountMenu(name, roleLabel)}
        data-user-menu
      >
        <Avatar name={name} size="sm" tooltip={false} />
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        <div className="px-2.5 pt-2 pb-1">
          <p className="text-sm font-semibold">{name}</p>
          <p className="text-xs text-[var(--color-text-secondary)]">{roleLabel}</p>
        </div>
        <MenuSeparator />
        {places.map((p) => {
          const I = ICONS[p.icon];
          const label = lang === "en" ? p.en : p.label;
          return (
            <MenuItem key={p.key} value={p.key} label={label} onSelect={() => router.push(p.href)} aria-current={here === p.href ? "page" : undefined} data-account-link={p.href}>
              <I aria-hidden="true" strokeWidth={here === p.href ? 2.25 : 1.75} size={16} />
              {label}
            </MenuItem>
          );
        })}
        {places.length > 0 && <MenuSeparator />}
        <MenuGroup>
          <MenuGroupLabel>{t.theme}</MenuGroupLabel>
          <MenuRadioGroup<Theme> name={t.theme} value={theme} onValueChange={(v) => v && setTheme(v)}>
            {THEME_CHOICES.map(({ v, label, en, I }) => (
              <MenuRadioItem key={v} value={v} label={lang === "en" ? en : label} closeOnSelect={false} data-theme-choice={v}>
                <I aria-hidden="true" strokeWidth={1.75} size={16} />
                {lang === "en" ? en : label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>{t.sounds}</MenuGroupLabel>
          <MenuRadioGroup<SoundChoice> name={t.sounds} value={sound} onValueChange={(v) => v && setSound(v)}>
            {SOUND_CHOICES.map(({ v, label, en, I }) => (
              <MenuRadioItem key={v} value={v} label={lang === "en" ? en : label} closeOnSelect={false} data-sound-choice={v}>
                <I aria-hidden="true" strokeWidth={1.75} size={16} />
                {lang === "en" ? en : label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        {/* each language in its own words, with its code for a screen reader (lang on the item) */}
        <MenuGroup>
          <MenuGroupLabel>{t.language}</MenuGroupLabel>
          <MenuRadioGroup<AdminLang> name={t.language} value={lang} onValueChange={(v) => v && void pickLang(v)}>
            {LANG_CHOICES.map(({ v, label }) => (
              <MenuRadioItem key={v} value={v} label={label} closeOnSelect={false} lang={v} data-lang-choice={v}>
                <span aria-hidden="true" className="w-4 text-center text-[11px] font-semibold uppercase text-[var(--color-text-secondary)]">{v}</span>
                {label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem value="customise" label={t.customise} onSelect={onCustomise} data-nav-customise>
          <PanelLeft aria-hidden="true" strokeWidth={1.75} size={16} />
          {t.customise}
        </MenuItem>
        <MenuSeparator />
        {/* ends the person's session: an agent may not press it (data-agent-confirm) */}
        <MenuItem value="signout" label={t.signOut} onSelect={() => void signOut()} data-agent-confirm data-signout>
          <LogOut aria-hidden="true" strokeWidth={1.75} size={16} />
          {t.signOut}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/**
 * The admin frame (ADR 0021). Desk: a sidebar with nine places named after the work; a top bar
 * with search, notifications and the account menu (after-sales, Journal, Settings, theme,
 * language, sign-out). Phone: the same top bar, and a bottom bar with the role's four daily
 * places and "Plus", which opens the full sidebar as a drawer.
 */
export function Shell({
  name,
  role,
  unanswered,
  ui: initialUi,
  saved = [],
  prefs: initialPrefs = DEFAULT_PREFS,
  children,
  nav,
  adoptLang = null,
  seen: marks = [],
  demoEnds = null,
  assistant = false,
}: {
  name: string;
  role: Role;
  unanswered: number;
  /** the adm-ui cookie, read by the layout (ADR 0007) */
  ui: Ui;
  /** saved views this person may see (CON-90), listed under their page */
  saved?: readonly SavedView[];
  /** this person's own sidebar choices (CON-91), read from admin_prefs by the layout */
  prefs?: NavPrefs;
  children: ReactNode;
  /** CON-72 previews only: try a new sidebar inside the real frame */
  nav?: ReactNode;
  /** a language this person chose on another device (CON-97): this device takes it on */
  adoptLang?: AdminLang | null;
  /** the tours and first-visit tips this person has seen (CON-310), from admin_prefs */
  seen?: readonly string[];
  /** when the practice demo deletes itself (CON-310 step 5); null with no demo running */
  demoEnds?: string | null;
  /** whether this person has the assistant (CON-335) */
  assistant?: boolean;
}) {
  const { lang, adopt } = useAdminLang();
  const t = SHELL_TEXT[lang];
  useEffect(() => {
    if (adoptLang) adopt(adoptLang);
  }, [adoptLang, adopt]);
  const [ui, setUi] = useState(initialUi);
  // every change is saved at once in the cookie, so the next page load renders it server-side
  const save = useCallback((next: (u: Ui) => Ui) => {
    setUi((u) => {
      const n = next(u);
      document.cookie = uiCookie(n);
      return n;
    });
  }, []);
  // "[" folds the rail, as in Linear; never while typing
  useEffect(() => {
    const on = (ev: KeyboardEvent) => {
      if (ev.key !== "[" || ev.metaKey || ev.ctrlKey || ev.altKey || ev.defaultPrevented) return;
      const t = ev.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      ev.preventDefault();
      save((u) => withRail(u, !u.rail));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [save]);
  const path = usePathname();
  const [drawer, setDrawer] = useState(false);
  const here = currentHref(path, placesFor(role));
  const search = useSearchParams();
  const viewsFor = useMemo(() => {
    const params = new URLSearchParams(search?.toString() ?? "");
    return (href: string) => savedFor(href, saved, path, params);
  }, [saved, path, search]);
  // the person's own sidebar (CON-91): shown at once, saved shortly after the last change so a
  // drag that passes over five places writes once. The phone bar keeps the role's four primaries.
  const [prefs, setPrefs] = useState(initialPrefs);
  const { saveFailed, resetFailed } = t;
  const [editing, setEditing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changePrefs = useCallback((p: NavPrefs) => {
    setPrefs(p);
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(async () => {
      pending.current = null;
      if (!(await savePrefs(p)).ok) toast.error(saveFailed);
    }, 400);
  }, [saveFailed]);
  const reset = useCallback(async () => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    setPrefs(DEFAULT_PREFS);
    if (!(await resetPrefs()).ok) toast.error(resetFailed);
  }, [resetFailed]);
  const defaults = useMemo(() => sidebarFor(role), [role]);
  const { top, rest, account } = applyPrefs(defaults, prefs, here);
  const bar = phoneBarFor(role);
  // from the role's own list, so hiding an entry never takes a tab away
  const tabs = tabsAt(defaults, path);
  // a page change closes the drawer (the link inside it was the reason it was open). Done while
  // rendering, not in an effect, so the new page never paints once with the drawer still open.
  // The query counts too: a saved view opens the same page with another address.
  const at = `${path}?${search?.toString() ?? ""}`;
  const [seen, setSeen] = useState(at);
  if (seen !== at) {
    setSeen(at);
    setDrawer(false);
    setNotifOpen(false);
  }

  const fold = (key: string, open: boolean) => save((u) => setSection(u, key, open));
  const sideNav = nav ?? (
    <SideNav
      aria-label="Admin"
      collapsible={{
        isCollapsed: ui.rail,
        onCollapsedChange: (c: boolean) => save((u) => withRail(u, c)),
        hasButton: true,
        buttonLabel: ui.rail ? t.unfoldMenu : t.foldMenu,
      }}
      data-nav="side"
    >
      <Entries entries={top} title={t.main} ui={ui} onToggle={fold} here={here} unanswered={unanswered} />
      {rest.length > 0 && <hr className="mx-2 my-2 border-0 border-t border-[var(--color-border)]" data-nav-divider />}
      <Entries entries={rest} title={t.manage} ui={ui} onToggle={fold} here={here} unanswered={unanswered} />
    </SideNav>
  );

  const topNav = (
    <TopNav
      label={t.topBar}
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
            <span className="flex-1 text-left">{t.searchHint}</span>
            <Kbd keys="mod+k" />
          </button>
          <span className="md:hidden">
            <IconButton
              variant="ghost"
              label={t.search}
              icon={<Search aria-hidden="true" strokeWidth={1.75} size={18} />}
              onClick={openPalette}
              data-search-open
            />
          </span>
          {assistant && (
            <IconButton
              variant="ghost"
              label={t.assistant}
              onClick={toggleAssistant}
              icon={<Sparkles aria-hidden="true" strokeWidth={1.75} size={18} />}
              data-assistant-button
            />
          )}
          <IconButton
            variant="ghost"
            label={t.help}
            onClick={() => openHelp()}
            icon={<CircleHelp aria-hidden="true" strokeWidth={1.75} size={18} />}
            data-help-button
          />
          <IconButton
            variant="ghost"
            label={t.notifications}
            onClick={() => setNotifOpen(true)}
            icon={<Bell aria-hidden="true" strokeWidth={1.75} size={18} />}
            data-notif-link
          />
          <UserMenu name={name} role={role} places={account} here={here} onCustomise={() => setEditing(true)} />
        </div>
      }
    />
  );

  return (
    <SavedCtx value={viewsFor}>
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
        {/* .page is a grid (shared.css): without minmax(0, 1fr) a wide child (a scrolling strip, a
            table) widens the one column past the screen, and the shell clips it out of sight */}
        <div key={path} className="page grid-cols-[minmax(0,1fr)] pb-24 md:pb-0" id="contenu" data-page>
          {tabs && <SubNav className="pb-0 sm:pb-0" label={lang === "en" ? tabs.en : tabs.label} items={tabs.items.map((i) => ({ href: i.href, label: lang === "en" ? i.en : i.label }))} here={path} />}
          {/* a div, not a p: the page caps every paragraph at 72ch (shared.css), and the banner spans the page like the tip and the list (CON-362) */}
          {demoEnds && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-element)] border border-[var(--color-border-warning)] bg-[var(--color-warning-muted)] px-3 py-2 text-sm text-[var(--color-on-warning-muted)]" role="status" data-demo-banner>
              <FlaskConical aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0" />
              <span className="min-w-0 flex-1">{t.demo(formatDateTime(demoEnds))}</span>
              {can(role, "practice.wipe") && <Link className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 md:min-h-8" href="/admin/settings/demo">{t.demoManage}</Link>}
            </div>
          )}
          <FirstHint path={path} role={role} seen={marks} />
          {children}
        </div>
      </AppShell>
      <nav
        aria-label={t.shortcuts}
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
                  {item.href === INBOX ? t.inboxShort : lang === "en" ? item.en : item.label}
                  {item.href === INBOX && unanswered > 0 && (
                    <span className="sr-only">{t.unanswered(unanswered)}</span>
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
      <NavEditor lang={lang} open={editing} onOpenChange={setEditing} sidebar={defaults} prefs={prefs} onChange={changePrefs} onReset={reset} />
      <NotificationsSheet open={notifOpen} onOpenChange={setNotifOpen} title={t.notifications} />
    </SavedCtx>
  );
}
