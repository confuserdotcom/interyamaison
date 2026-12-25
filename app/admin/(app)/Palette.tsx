"use client";
import { formatPhone } from "@/lib/admin/phone";
import { useT } from "@/app/admin/Providers";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { CommandPalette, CommandPaletteFooter, CommandPaletteInput } from "@astryxdesign/core/CommandPalette";
import { Kbd } from "@astryxdesign/core/Kbd";
import type { SearchableItem, SearchSource } from "@astryxdesign/core/Typeahead";
import type { Role } from "@/lib/auth/access";
import { placesFor } from "@/lib/admin/nav";
import { groupHits } from "@/lib/admin/search/kinds";
import { openKeys } from "@/components/admin/ui";
import { KEYS_TEXT } from "@/lib/admin/keys";
import { searchHelp } from "@/lib/admin/help/find";
import { openHelp } from "./aide/Help";
import { searchAction } from "./search/actions";

/** a row: its id is the page it opens, so selecting it is just going there */
type Row = SearchableItem<{ group: string; meta: string }>;

const row = (href: string, group: string, title: string, meta = ""): Row => ({ id: href, label: title, auxiliaryData: { group, meta } });

/** not a page: the row that opens the shortcut sheet (CON-93) */
const KEYS = "#keys";
/** not a page either: a help article, opened in the help panel beside the page (CON-310) */
const HELP = "#help:";
const isHelp = (href: string) => href.startsWith(HELP);

/**
 * The command palette (docs/ADMIN-DESIGN.md §4), on Astryx: places to go and search hits.
 * Arrows + Enter open, Cmd/Ctrl+Enter opens in a new tab, Esc closes. Typing two letters or
 * more asks the server; the last row always offers the full search page for that text, so a
 * search that finds nothing here still has somewhere to go.
 */
export default function Palette({ open, role, onClose }: { open: boolean; role: Role; onClose: () => void }) {
  const t = useT();
  const router = useRouter();

  const source: SearchSource<Row> = useMemo(() => {
    const keysRow = row(KEYS, t("Aide"), KEYS_TEXT[t.lang].palette);
    const places = (term: string) => [
      ...placesFor(role)
        .filter((i) => !term || `${i.label} ${i.en}`.toLowerCase().includes(term))
        .slice(0, term ? 5 : 8)
        .map((i) => row(i.href, t("Aller à"), t.lang === "en" ? i.en : i.label)),
      ...(!term || /^(rac|cla|key|sho|aide|help)/.test(term) || keysRow.label.toLowerCase().includes(term) ? [keysRow] : []),
    ];
    return {
      bootstrap: () => places(""),
      async search(q) {
        const term = q.trim();
        const go = places(term.toLowerCase());
        if (term.length < 2) return go;
        // the help answers "how do I…": its best three articles, after the records found
        const help = searchHelp(term, t.lang, role).slice(0, 3).map((a) => row(`${HELP}${a.id}`, t("Aide"), a.title[t.lang], a.summary[t.lang]));
        const all = row(`/admin/search?q=${encodeURIComponent(term)}`, t("Recherche"), t("Tous les résultats pour « {q} »", { q: term }));
        try {
          const r = await searchAction(term);
          const found = groupHits(r.hits).flatMap((g) =>
            g.hits.map((h) => row(h.href, g.label, h.title, [formatPhone(h.ref), h.subtitle].filter(Boolean).join(", "))));
          return [...found, ...go, ...help, all];
        } catch {
          // the search page says what went wrong and lets them retry
          return [...go, ...help, all];
        }
      },
    };
  }, [role, t]);

  return (
    <CommandPalette<Row>
      isOpen={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
      searchSource={source}
      value=""
      onValueChange={(href) => {
        if (href === KEYS) { onClose(); openKeys(); }
        else if (isHelp(href)) { onClose(); openHelp(href.slice(HELP.length)); }
        else if (href) router.push(href);
      }}
      label={t("Rechercher et aller à")}
      width={640}
      // 480 px on a desk; the phone rule in astryx.css raises it to the whole screen
      maxHeight="var(--palette-max, 480px)"
      data-palette
      // Enter with nothing highlighted yet (Astryx waits for an arrow key) opens the first row,
      // so "type, Enter" works. Cmd/Ctrl+Enter opens the row in a new tab and keeps the palette.
      onKeyDownCapture={(e: React.KeyboardEvent) => {
        if (e.key !== "Enter") return;
        const lit = (e.target as HTMLElement).getAttribute("aria-activedescendant");
        const el = lit ? document.getElementById(lit) : (e.currentTarget as HTMLElement).querySelector("[role=option]");
        const href = el?.getAttribute("data-value");
        if (!href || (lit && !(e.metaKey || e.ctrlKey))) return;
        e.preventDefault();
        e.stopPropagation();
        if (href === KEYS) { onClose(); openKeys(); }
        else if (isHelp(href)) { onClose(); openHelp(href.slice(HELP.length)); }
        else if (e.metaKey || e.ctrlKey) window.open(href, "_blank", "noopener");
        else { onClose(); router.push(href); }
      }}
      input={
        <div className="flex items-center gap-1 pr-2">
          <div className="min-w-0 flex-1">
            <CommandPaletteInput placeholder={t("Nom, téléphone, C-2026-…, page")} aria-label={t("Rechercher un client, une commande, un devis, ou une page")} data-palette-input />
          </div>
          {/* a phone has no Esc key and the palette fills the screen: this is the way out */}
          <button type="button" onClick={onClose} className="min-h-11 shrink-0 px-2 text-sm font-medium text-[var(--color-text-secondary)] md:hidden" data-palette-close>
            {t("Annuler")}
          </button>
        </div>
      }
      renderItem={(item) => (
        <span className="flex min-w-0 flex-col py-0.5">
          <span className="truncate">{item.label}</span>
          {item.auxiliaryData?.meta && <span className="truncate text-xs text-[var(--color-text-secondary)]">{item.auxiliaryData.meta}</span>}
        </span>
      )}
      emptySearchText={t("Rien ici. Entrée ouvre la recherche complète.")}
      footer={
        // the keys are no use on a phone: the footer shows from tablet up
        <CommandPaletteFooter className="hidden md:flex">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-secondary)]">
            <span><Kbd keys="up" /> <Kbd keys="down" /> {t("choisir")}</span>
            <span><Kbd keys="enter" /> {t("ouvrir")}</span>
            <span className="hidden md:inline"><Kbd keys="mod+enter" /> {t("nouvel onglet")}</span>
            <span><Kbd keys="escape" /> {t("fermer")}</span>
          </span>
        </CommandPaletteFooter>
      }
    />
  );
}
