"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Role } from "@/lib/auth/access";
import { groupsFor } from "@/lib/admin/nav";
import { type Hit, groupHits } from "@/lib/admin/search/kinds";
import { searchAction } from "./search/actions";

type Row = { key: string; group: string; title: string; meta: string; href: string };

/** the command palette (docs/ADMIN-DESIGN.md §4): places and search hits, arrows + Enter, Esc closes */
export default function Palette({ open, role, onClose }: { open: boolean; role: Role; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const id = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); input.current?.select(); }
    if (!open && d.open) d.close();
  }, [open]);

  // search 150 ms after typing stops; a slower older answer never replaces a newer one
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const mine = ++seq.current;
    const t = setTimeout(async () => {
      setState("busy");
      try {
        const r = await searchAction(term);
        if (mine !== seq.current) return;
        setHits(r.hits);
        setActive(0);
        setState(r.failed ? "failed" : "idle");
      } catch {
        if (mine === seq.current) setState("failed");
      }
    }, 150);
    return () => clearTimeout(t);
  }, [q]);

  const rows: Row[] = useMemo(() => {
    const term = q.trim().toLowerCase();
    const places = groupsFor(role).flatMap((g) => g.items)
      .filter((i) => !term || i.label.toLowerCase().includes(term))
      .map((i) => ({ key: `p-${i.href}`, group: "Aller à", title: i.label, meta: "", href: i.href }));
    const found = groupHits(hits).flatMap((g) => g.hits.map((h) => ({
      key: `${h.kind}-${h.id}`, group: g.label, title: h.title, meta: [h.ref, h.subtitle].filter(Boolean).join(", "), href: h.href,
    })));
    return [...found, ...places.slice(0, term ? 5 : 8)];
  }, [q, hits, role]);

  const change = (v: string) => {
    setQ(v);
    setActive(0);
    if (v.trim().length < 2) { setHits([]); setState("idle"); }
  };

  const go = (r: Row | undefined) => {
    if (!r) return;
    onClose();
    router.push(r.href);
  };
  const onKey = (e: React.KeyboardEvent) => {
    // a search field eats the first Esc to clear itself; the palette closes on the first one
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const r = rows[active];
      if (r && (e.metaKey || e.ctrlKey)) window.open(r.href, "_blank", "noopener");
      else if (r) go(r);
      else if (q.trim().length >= 2) go({ key: "all", group: "", title: "", meta: "", href: `/admin/search?q=${encodeURIComponent(q.trim())}` });
    }
  };

  let last = "";
  return (
    <dialog ref={dialog} className="palette" aria-label="Rechercher et aller à" onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <div className="palette-box" onKeyDown={onKey}>
        <label className="search palette-input">
          <span className="sr-only">Rechercher un client, une commande, un devis, ou une page</span>
          <Search aria-hidden="true" strokeWidth={1.75} />
          <input
            ref={input} type="search" value={q} onChange={(e) => change(e.target.value)} placeholder="Nom, téléphone, C-2026-…, page"
            role="combobox" aria-expanded={rows.length > 0} aria-controls={`${id}-list`} aria-activedescendant={rows[active] ? `${id}-${active}` : undefined}
            autoComplete="off" enterKeyHint="go" data-palette-input
          />
        </label>
        <p className="sr-only" role="status" aria-live="polite">
          {state === "busy" ? "Recherche…" : state === "failed" ? "Recherche indisponible" : q.trim().length >= 2 ? `${hits.length} résultat${hits.length > 1 ? "s" : ""}` : ""}
        </p>
        {state === "failed" && <p className="palette-note" role="alert">Recherche indisponible. Réessayez.</p>}
        {state === "idle" && q.trim().length >= 2 && hits.length === 0 && <p className="palette-note">Aucun résultat pour « {q.trim()} ».</p>}
        <ul className="palette-list" id={`${id}-list`} role="listbox" aria-label="Résultats">
          {rows.map((r, i) => {
            const head = r.group !== last ? r.group : null;
            last = r.group;
            return (
              <li key={r.key} role="presentation">
                {head && <p className="palette-group" aria-hidden="true">{head}</p>}
                <a
                  id={`${id}-${i}`} role="option" aria-selected={i === active} href={r.href} className="palette-row"
                  onMouseMove={() => setActive(i)} onClick={(e) => { e.preventDefault(); go(r); }} data-palette-row={r.href}
                >
                  <span className="palette-title">{r.title}</span>
                  {r.meta && <span className="meta">{r.meta}</span>}
                </a>
              </li>
            );
          })}
        </ul>
        <p className="palette-foot meta">↑ ↓ pour choisir, Entrée pour ouvrir, Échap pour fermer</p>
      </div>
    </dialog>
  );
}
