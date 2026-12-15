"use client";
import { useKitLang } from "@/lib/admin/lang-context";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TextInput } from "@astryxdesign/core/TextInput";
import { listHref, type ListQuery } from "@/lib/admin/ui/listQuery";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";
import { MotionList } from "./MotionList";

export type ListTab<Key extends string> = { key: Key; label: string; count?: number };

/**
 * Every long admin list: search, tabs with counts, filters, rows, and an empty state that says
 * what to do (principles 2, 3, 4, 5). The page reads the query on the server with
 * `readListQuery(searchParams, tabKeys)`, loads the rows, and passes both here.
 * Typing in the search updates the address after a short pause, so the server does the search.
 */
export function DataList<Key extends string>({
  path,
  query,
  tabs,
  searchLabel,
  filters,
  empty,
  children,
  lang: forcedLang,
}: {
  path: string;
  query: ListQuery<Key>;
  tabs: readonly ListTab<Key>[];
  /** e.g. "Nom, téléphone ou numéro" — says what can be searched */
  searchLabel: string;
  /** filter chips or selects; their links come from listHref */
  filters?: ReactNode;
  /** shown when the tab has nothing and no search is typed */
  empty: { title: string; description?: string; action?: ReactNode };
  /** the rows, each with a stable key */
  children: ReactNode;
  lang?: AdminLang;
}) {
  const lang = useKitLang(forcedLang);
  const t = kitText(lang);
  const router = useRouter();
  const [q, setQ] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const keys = tabs.map((x) => x.key);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A back/forward navigation changes the address under us: follow it (adjusting state
  // during render, as React recommends, instead of an effect).
  const [seenQ, setSeenQ] = useState(query.q);
  if (seenQ !== query.q) {
    setSeenQ(query.q);
    setQ(query.q);
  }
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  function search(next: string) {
    setQ(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      startTransition(() => router.replace(listHref(path, query, keys, { q: next.trim() }), { scroll: false }));
    }, 250);
  }

  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);

  return (
    <section className="flex flex-col gap-3" data-list aria-busy={pending}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        {tabs.length > 1 && (
          <TabList value={query.tab} onChange={() => {}} hasDivider overflow="auto">
            {tabs.map((tab) => (
              <Tab
                key={tab.key}
                value={tab.key}
                label={tab.label}
                href={listHref(path, query, keys, { tab: tab.key })}
                endContent={tab.count ? <Badge label={tab.count > 99 ? "99+" : String(tab.count)} /> : undefined}
              />
            ))}
          </TabList>
        )}
        <TextInput
          type="search"
          label={t.search}
          isLabelHidden
          placeholder={searchLabel}
          startIcon="search"
          value={q}
          onChange={search}
          isLoading={pending}
          width="min(100%, 320px)"
        />
      </div>
      {filters && <div className="flex flex-wrap gap-2">{filters}</div>}

      {hasRows ? (
        <MotionList className="flex flex-col divide-y divide-[var(--color-border)]">{children}</MotionList>
      ) : query.q ? (
        <EmptyState
          headingLevel={2}
          title={t.emptySearch(query.q)}
          description={t.emptySearchHint}
          actions={<Button label={t.clearSearch} onClick={() => search("")} />}
        />
      ) : (
        <EmptyState headingLevel={2} title={empty.title} description={empty.description} actions={empty.action} />
      )}
    </section>
  );
}
