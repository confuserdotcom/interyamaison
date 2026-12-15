"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { viewText, type ViewLang } from "./strings";
import type { ViewNav } from "./types";
import { useViewNav } from "./useViewNav";

/**
 * Nothing matches: says so and offers the way out (clear filters and search) in one press.
 * A page with nothing at all, filters or not, passes its own `title` (e.g. "Aucun client ne correspond.").
 */
export function ViewEmpty({ nav, title, lang: forcedLang }: { nav: ViewNav; title?: string; lang?: ViewLang }) {
  const lang = useKitLang(forcedLang);
  const t = viewText(lang);
  const { go } = useViewNav(nav.spec, nav.query, nav.path, nav.page);
  const narrowed = nav.query.q !== "" || Object.keys(nav.query.f).length > 0;
  return (
    <div data-view-empty>
      <EmptyState
        headingLevel={2}
        title={title ?? t.empty}
        description={narrowed ? t.emptyHint : undefined}
        actions={narrowed ? <Button label={t.clearFilters} onClick={() => go({ q: "", f: {} })} /> : undefined}
      />
    </div>
  );
}
