"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Bookmark, BookmarkPlus, Columns3, LayoutGrid, ListFilter, Rows3, X } from "lucide-react";
import { Kbd } from "@astryxdesign/core/Kbd";
import { TextInput } from "@astryxdesign/core/TextInput";
import { cn } from "@/lib/admin/cn";
import { KEYS_TEXT } from "@/lib/admin/keys";
import { saveView } from "@/lib/admin/views/actions";
import { isViewPage } from "@/lib/admin/views/pages";
import { type Layout, writeView } from "@/lib/admin/views/query";
import type { SavedTab, TabCounts } from "@/lib/admin/views/tabs";
import { pinnedQuery, worthSaving } from "@/lib/admin/views/saved";
import { Menu, MenuCheckboxItem, MenuContent, MenuGroup, MenuGroupLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "../menu";
import { toast } from "../toast";
import { openKeys } from "../useListKeys";
import { NameDialog } from "./NameDialog";
import { viewText, type ViewLang } from "./strings";
import type { ViewField, ViewNav, ViewSortOption } from "./types";
import { useViewNav } from "./useViewNav";

const ICON = { list: Rows3, board: Columns3, cards: LayoutGrid } satisfies Record<Layout, unknown>;

const trigger =
  "inline-flex min-h-11 items-center gap-1.5 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] md:min-h-8 [&_svg]:text-[var(--color-icon-secondary)]";

/**
 * The one toolbar above every list (spec D12, CON-185; CON-87 before it). Row 1: tabs with counts,
 * the list's own (`counts`) then the saved views. Row 2: search, Filtrer, Trier and Affichage
 * (layout and grouping). Each change rewrites the address (ADR 0007), so the server sends the new rows and
 * the link can be shared as is. Behaviour (focus, arrows, Esc, phone sheet) is UI SDK's.
 */
export function ListToolbar({
  nav,
  fields,
  sorts,
  searchLabel,
  groupInList = false,
  counts,
  saved = [],
  columns = [],
  lang: forcedLang,
}: {
  nav: ViewNav;
  /** filterable fields, each with its values; those in `spec.groups` are offered as groups too */
  fields: readonly ViewField[];
  sorts: readonly ViewSortOption[];
  /** says what can be searched, e.g. "Nom, téléphone ou ville" */
  searchLabel: string;
  /** the list layout is cut into sections by a group (Orders, CON-133); the board always is */
  groupInList?: boolean;
  /** the tabs: one of `fields`, with how many rows each value would show (`countTabs`) */
  counts?: TabCounts;
  /** the saved views of this page (`savedTabs`) */
  saved?: readonly SavedTab[];
  /** the columns a person may hide, with their labels: they need `columns` in the page's spec (CON-176) */
  columns?: readonly { key: string; label: string }[];
  lang?: ViewLang;
}) {
  const lang = useKitLang(forcedLang);
  const { spec, query } = nav;
  const t = viewText(lang);
  const { go, pending } = useViewNav(spec, query, nav.path, nav.page);

  // search: type freely, the address follows after a short pause; Back/Forward is followed too
  const [q, setQ] = useState(query.q);
  const [seenQ, setSeenQ] = useState(query.q);
  if (seenQ !== query.q) {
    setSeenQ(query.q);
    setQ(query.q);
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  function search(next: string) {
    setQ(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: next }), 250);
  }

  // the switch moves at once; the address (and the rows) follow
  const [view, setView] = useState(query.view);
  const [seenView, setSeenView] = useState(query.view);
  if (seenView !== query.view) {
    setSeenView(query.view);
    setView(query.view);
  }

  function toggle(field: string, value: string, on: boolean) {
    const cur = query.f[field] ?? [];
    const next = on ? [...cur, value] : cur.filter((v) => v !== value);
    const f = { ...query.f, [field]: next };
    if (!next.length) delete f[field];
    go({ f });
  }

  const label = (field: string, value: string) => {
    const fd = fields.find((x) => x.key === field);
    return { field: fd?.label ?? field, value: fd?.options.find((o) => o.value === value)?.label ?? value };
  };
  // one value of the tabs' field is a tab that is on: a chip would say it twice
  const tab = counts && query.f[counts.field]?.length === 1 ? query.f[counts.field][0] : null;
  const chips = Object.entries(query.f).filter(([k]) => !(tab && k === counts?.field)).flatMap(([k, vs]) => vs.map((v) => ({ k, v, ...label(k, v) })));
  const groupFields = fields.filter((fd) => spec.groups.includes(fd.key));
  // a list may also show everything as one block; a board always needs columns
  const listGroups = groupInList && query.view === "list";
  const layouts = spec.layouts.length > 1;
  const grouping = (query.view === "board" || listGroups) && groupFields.length > 0;
  // hiding columns only means something on the table
  const hideable = query.view === "list" ? columns.filter((c) => spec.columns?.includes(c.key)) : [];
  const hidden = query.hide ?? [];
  const Shown = ICON[view];
  const menuFields = fields.filter((fd) => fd.menu !== false);
  const sortLabel = sorts.find((s) => s.key === query.sort.key)?.label ?? query.sort.key;
  const Dir = query.sort.dir === "desc" ? ArrowDownWideNarrow : ArrowUpNarrowWide;

  // a filtered, sorted or re-laid list can be named and found again in the sidebar (CON-90)
  const [naming, setNaming] = useState(false);
  const canSave = isViewPage(nav.page) && worthSaving(spec, query);
  async function save(name: string) {
    const r = await saveView({ page: nav.page, name, qs: pinnedQuery(spec, query), lang });
    if (!r.ok) return r.error;
    toast(t.saved(name));
  }

  return (
    <div className="flex flex-col gap-2" data-view-bar aria-busy={pending}>
      {(counts || saved.length > 0) && <Tabs nav={nav} fields={fields} counts={counts} saved={saved} tab={tab} label={t.views} all={t.all} />}
      <div className="flex flex-wrap items-center gap-2">
        <div className="order-last w-full sm:order-none sm:max-w-80 sm:flex-1">
          <TextInput
            type="search"
            label={t.search}
            isLabelHidden
            placeholder={searchLabel}
            startIcon="search"
            value={q}
            onChange={search}
            isLoading={pending}
            width="100%"
          />
        </div>

        {menuFields.length > 0 && (
          <Menu>
            <MenuTrigger className={trigger} data-view-filter>
              <ListFilter aria-hidden="true" size={16} strokeWidth={1.75} />
              {t.filter}
              {chips.length > 0 && <span className="tabular-nums text-[var(--color-text-secondary)]">{chips.length}</span>}
            </MenuTrigger>
            <MenuContent align="end" className="w-64">
              {menuFields.map((fd, i) => (
                <MenuGroup key={fd.key}>
                  {i > 0 && <MenuSeparator />}
                  <MenuGroupLabel>{fd.label}</MenuGroupLabel>
                  {fd.options.map((o) => (
                    <MenuCheckboxItem
                      key={o.value}
                      value={`${fd.key}:${o.value}`}
                      label={o.label}
                      closeOnSelect={false}
                      checked={(query.f[fd.key] ?? []).includes(o.value)}
                      onCheckedChange={(on: boolean) => toggle(fd.key, o.value, on)}
                    >
                      {o.label}
                    </MenuCheckboxItem>
                  ))}
                </MenuGroup>
              ))}
            </MenuContent>
          </Menu>
        )}

        {sorts.length > 1 && (
          <Menu>
            <MenuTrigger className={trigger} data-view-sort>
              <Dir aria-hidden="true" size={16} strokeWidth={1.75} />
              <span className="sr-only">{t.sort} : </span>
              {sortLabel}
            </MenuTrigger>
            <MenuContent align="end" className="w-56">
              <MenuGroup>
                <MenuGroupLabel>{t.sort}</MenuGroupLabel>
                <MenuRadioGroup name={t.sort} value={query.sort.key} onValueChange={(key) => key && go({ sort: { ...query.sort, key } })}>
                  {sorts.map((s) => (
                    <MenuRadioItem key={s.key} value={s.key} label={s.label} closeOnSelect={false}>
                      {s.label}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuGroup>
              <MenuSeparator />
              {/* its own name: the menu keys a radio group by name, and one shared with the keys mixed the two up (CON-175) */}
              <MenuRadioGroup<"asc" | "desc"> name={`${t.sort}-order`} value={query.sort.dir} onValueChange={(dir) => dir && go({ sort: { ...query.sort, dir } })}>
                <MenuRadioItem value="asc" label={t.asc}>
                  <ArrowUpNarrowWide aria-hidden="true" size={16} strokeWidth={1.75} />
                  {t.asc}
                </MenuRadioItem>
                <MenuRadioItem value="desc" label={t.desc}>
                  <ArrowDownWideNarrow aria-hidden="true" size={16} strokeWidth={1.75} />
                  {t.desc}
                </MenuRadioItem>
              </MenuRadioGroup>
            </MenuContent>
          </Menu>
        )}

        {(layouts || grouping || hideable.length > 0) && (
          <Menu>
            <MenuTrigger className={trigger} data-view-display>
              <Shown aria-hidden="true" size={16} strokeWidth={1.75} />
              {t.layout}
            </MenuTrigger>
            <MenuContent align="end" className="w-56">
              {layouts && (
                <MenuGroup>
                  <MenuGroupLabel>{t.layout}</MenuGroupLabel>
                  <MenuRadioGroup<Layout> name={t.layout} value={view} onValueChange={(next) => { if (!next) return; setView(next); go({ view: next }); }}>
                    {spec.layouts.map((l) => {
                      const I = ICON[l];
                      return (
                        <MenuRadioItem key={l} value={l} label={t.layouts[l]}>
                          <I aria-hidden="true" size={16} strokeWidth={1.75} />
                          {t.layouts[l]}
                        </MenuRadioItem>
                      );
                    })}
                  </MenuRadioGroup>
                </MenuGroup>
              )}
              {layouts && grouping && <MenuSeparator />}
              {grouping && (
                <MenuGroup>
                  <MenuGroupLabel>{t.group}</MenuGroupLabel>
                  <MenuRadioGroup name={t.group} value={query.group ?? ""} onValueChange={(g) => go({ group: g || null })}>
                    {groupFields.map((g) => (
                      <MenuRadioItem key={g.key} value={g.key} label={g.label}>
                        {g.label}
                      </MenuRadioItem>
                    ))}
                    {listGroups && (
                      <MenuRadioItem value="" label={t.noGroup}>
                        {t.noGroup}
                      </MenuRadioItem>
                    )}
                  </MenuRadioGroup>
                </MenuGroup>
              )}
              {(layouts || grouping) && hideable.length > 0 && <MenuSeparator />}
              {hideable.length > 0 && (
                <MenuGroup>
                  <MenuGroupLabel>{t.columns}</MenuGroupLabel>
                  {hideable.map((c) => (
                    <MenuCheckboxItem
                      key={c.key}
                      value={`col:${c.key}`}
                      label={c.label}
                      closeOnSelect={false}
                      checked={!hidden.includes(c.key)}
                      onCheckedChange={(on: boolean) => go({ hide: on ? hidden.filter((k) => k !== c.key) : [...hidden, c.key] })}
                      data-view-column={c.key}
                    >
                      {c.label}
                    </MenuCheckboxItem>
                  ))}
                </MenuGroup>
              )}
            </MenuContent>
          </Menu>
        )}

        {canSave && (
          <button type="button" onClick={() => setNaming(true)} className={cn(trigger, "sm:ml-auto")} data-view-save>
            <BookmarkPlus aria-hidden="true" size={16} strokeWidth={1.75} />
            {t.saveView}
          </button>
        )}

        {/* the keyboard hint (CON-93): desk only, where there is a keyboard */}
        <button
          type="button"
          onClick={openKeys}
          className={cn(
            "hidden min-h-8 items-center gap-1.5 rounded-[var(--radius-element)] px-2 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)] lg:inline-flex",
            !canSave && "lg:ml-auto",
          )}
          data-keys-hint
        >
          <Kbd keys="?" />
          {KEYS_TEXT[lang].hint}
        </button>
      </div>

      <NameDialog open={naming} onOpenChange={setNaming} title={t.saveTitle} description={t.saveHint} submitLabel={t.save} onSubmit={save} lang={lang} />

      {chips.length > 0 && (
        <ul className="flex flex-wrap items-center gap-1.5" aria-label={t.filter}>
          {chips.map((c) => (
            <li key={`${c.k}:${c.v}`}>
              <button
                type="button"
                onClick={() => toggle(c.k, c.v, false)}
                aria-label={t.removeFilter(c.field, c.value)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-background-muted)] py-0 pr-1.5 pl-3 text-sm md:min-h-7",
                  "hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)]",
                )}
                data-view-chip={`${c.k}:${c.v}`}
              >
                <span className="text-[var(--color-text-secondary)]">{c.field}</span>
                <span className="font-medium">{c.value}</span>
                <X aria-hidden="true" size={14} strokeWidth={2} className="text-[var(--color-icon-secondary)]" />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => go({ f: {} })}
              className="inline-flex min-h-11 items-center px-2 text-sm text-[var(--color-text-secondary)] underline-offset-2 hover:text-[var(--color-text-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] md:min-h-7"
              data-view-clear
            >
              {t.clearFilters}
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

/** row 1. Links, not buttons: a tab is an address, so it opens in a new tab and can be sent */
function Tabs({ nav, fields, counts, saved, tab, label, all }: {
  nav: ViewNav; fields: readonly ViewField[]; counts?: TabCounts; saved: readonly SavedTab[]; tab: string | null; label: string; all: string;
}) {
  const { spec, query, path } = nav;
  const bar = useRef<HTMLUListElement>(null);
  const href = (f: Record<string, string[]>) => { const qs = writeView(spec, { ...query, f }); return qs ? `${path}?${qs}` : path; };
  const mine = saved.find((s) => s.here);
  const own: { key: string; name: string; href: string; here: boolean; count: number }[] = [];
  if (counts) {
    const { [counts.field]: cur, ...others } = query.f;
    own.push({ key: "all", name: all, href: href(others), here: !cur?.length && !mine, count: counts.all });
    for (const o of fields.find((x) => x.key === counts.field)?.options ?? []) {
      if (o.value in counts.by) own.push({ key: o.value, name: o.label, href: href({ ...others, [counts.field]: [o.value] }), here: tab === o.value && !mine, count: counts.by[o.value] });
    }
  }
  const on = mine?.id ?? own.find((x) => x.here)?.key;
  // on a narrow list the row scrolls sideways: keep the open tab in sight
  useEffect(() => {
    const ul = bar.current, li = ul?.querySelector<HTMLElement>('[aria-current="page"]')?.parentElement;
    if (ul && li) ul.scrollLeft = li.offsetLeft - (ul.clientWidth - li.clientWidth) / 2;
  }, [on]);
  return (
    <nav aria-label={label} className="border-b border-[var(--color-border)]" data-view-tabs>
      <ul ref={bar} className="relative -mb-px flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {[...own, ...saved.map((s) => ({ ...s, key: s.id, saved: true }))].map((x) => (
          <li key={x.key} className="shrink-0">
            <Link
              href={x.href} replace scroll={false} aria-current={x.here ? "page" : undefined} data-view-tab={x.key} data-count={x.count}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 border-b-2 px-2.5 text-sm whitespace-nowrap no-underline outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)] md:min-h-9",
                x.here ? "border-[var(--color-accent)] font-semibold text-[var(--color-text-primary)]" : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]",
              )}
            >
              {"saved" in x && <Bookmark aria-hidden="true" size={14} strokeWidth={1.75} />}
              {x.name}
              <span className="text-xs font-normal tabular-nums text-[var(--color-text-secondary)]">{x.count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
