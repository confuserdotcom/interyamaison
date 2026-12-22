"use client";
import { Columns3, LayoutGrid, List, SlidersHorizontal, X } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { PageHeader } from "@/components/admin/ui";
import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuTrigger } from "@/components/admin/ui/menu";
import { Segmented } from "@/components/admin/ui/segmented";

/* ---------- made-up clients (CON-72 prototype only) ---------- */

type Stage = "new" | "quoted" | "relaunch" | "ordered" | "delivered" | "idle";
type Client = {
  id: string;
  name: string;
  city: string;
  phone: string;
  source: "atelier" | "web";
  stage: Stage;
  piece: string;
  photo: string;
  total: number; // MAD, already paid or ordered
  last: number; // days since the last contact
  why: string; // the fact the stage was worked out from
};

const STAGES: { key: Stage; label: string; tone: string }[] = [
  { key: "new", label: "Nouveau contact", tone: "var(--color-icon-info)" },
  { key: "quoted", label: "Devis envoyé", tone: "var(--color-text-secondary)" },
  { key: "relaunch", label: "À relancer", tone: "var(--color-icon-warning)" },
  { key: "ordered", label: "En commande", tone: "var(--color-icon-accent)" },
  { key: "delivered", label: "Livré", tone: "var(--color-icon-success)" },
  { key: "idle", label: "Inactif", tone: "var(--color-border)" },
];
const STAGE = Object.fromEntries(STAGES.map((s) => [s.key, s])) as Record<Stage, (typeof STAGES)[number]>;

const CLIENTS: Client[] = [
  { id: "c1", name: "Salma Bennani", city: "Oujda", phone: "06 •• •• 12 40", source: "atelier", stage: "ordered", piece: "Miroir galet LED, 60 × 90", photo: "/photos/bain-galet-led.jpg", total: 4200, last: 1, why: "CMD-1042 en production" },
  { id: "c2", name: "Karim Tazi", city: "Oujda", phone: "06 •• •• 88 01", source: "web", stage: "ordered", piece: "Miroir rond LED, 80 cm", photo: "/photos/bain-rond-led.jpg", total: 3600, last: 2, why: "CMD-1038 en production" },
  { id: "c3", name: "Hôtel Atlas", city: "Saïdia", phone: "05 •• •• 40 22", source: "atelier", stage: "ordered", piece: "Miroir arche, 2 m", photo: "/photos/showroom-arche.jpg", total: 18400, last: 3, why: "CMD-1049 confirmée" },
  { id: "c4", name: "Nadia El Fassi", city: "Berkane", phone: "06 •• •• 31 77", source: "atelier", stage: "relaunch", piece: "Miroir organique laiton", photo: "/photos/organique-laiton.jpg", total: 0, last: 16, why: "Devis D-0311 sans réponse depuis 16 j" },
  { id: "c5", name: "Youssef Amrani", city: "Oujda", phone: "06 •• •• 09 53", source: "web", stage: "relaunch", piece: "Tableau médina", photo: "/photos/tableau-medina.jpg", total: 0, last: 21, why: "Devis D-0306 sans réponse depuis 21 j" },
  { id: "c6", name: "Riad Dar Zitoun", city: "Oujda", phone: "05 •• •• 66 10", source: "atelier", stage: "relaunch", piece: "3 miroirs capsule LED", photo: "/photos/bain-capsule-led.jpg", total: 9600, last: 190, why: "Dernière livraison il y a 6 mois" },
  { id: "c7", name: "Leila Chraibi", city: "Nador", phone: "06 •• •• 20 18", source: "web", stage: "relaunch", piece: "Miroir organique LED", photo: "/photos/bain-organique-led.jpg", total: 0, last: 15, why: "Devis D-0314 sans réponse depuis 15 j" },
  { id: "c8", name: "Imane Alaoui", city: "Oujda", phone: "06 •• •• 74 36", source: "atelier", stage: "quoted", piece: "Miroir ondulé sur pied", photo: "/photos/ondule-sur-pied.jpg", total: 0, last: 4, why: "Devis D-0322 envoyé il y a 4 j" },
  { id: "c9", name: "Omar Kettani", city: "Berkane", phone: "06 •• •• 58 90", source: "web", stage: "quoted", piece: "Miroir organique, meuble", photo: "/photos/bain-organique-meuble.jpg", total: 0, last: 6, why: "Devis D-0319 envoyé il y a 6 j" },
  { id: "c10", name: "Sofia Berrada", city: "Oujda", phone: "06 •• •• 03 61", source: "web", stage: "new", piece: "Tableau pivoine", photo: "/photos/tableau-pivoine.jpg", total: 0, last: 0, why: "Demande reçue ce matin" },
  { id: "c11", name: "Mehdi Ouazzani", city: "Taourirt", phone: "06 •• •• 47 85", source: "atelier", stage: "new", piece: "Coin prière CNC", photo: "/photos/cnc-coin-priere.jpg", total: 0, last: 1, why: "Demande reçue hier" },
  { id: "c12", name: "Hamza Idrissi", city: "Oujda", phone: "06 •• •• 92 14", source: "atelier", stage: "delivered", piece: "Miroir échelle", photo: "/photos/showroom-echelle.jpg", total: 2900, last: 9, why: "Livrée le 30 nov." },
  { id: "c13", name: "Amal Benjelloun", city: "Nador", phone: "06 •• •• 15 29", source: "web", stage: "delivered", piece: "Tableau arbre", photo: "/photos/tableau-arbre.jpg", total: 1800, last: 24, why: "Livrée le 15 nov." },
  { id: "c14", name: "Rachid Zerhouni", city: "Oujda", phone: "06 •• •• 81 50", source: "atelier", stage: "delivered", piece: "Miroir organique double", photo: "/photos/bain-organique-double.jpg", total: 6100, last: 41, why: "Livrée le 29 oct." },
  { id: "c15", name: "Ghita Lahlou", city: "Saïdia", phone: "06 •• •• 36 07", source: "web", stage: "idle", piece: "Tableau voilier", photo: "/photos/tableau-voilier.jpg", total: 1500, last: 240, why: "Rien depuis 8 mois" },
  { id: "c16", name: "Driss Fikri", city: "Oujda", phone: "06 •• •• 64 93", source: "atelier", stage: "idle", piece: "Tableau plume bleue", photo: "/photos/tableau-plume-bleue.jpg", total: 1200, last: 300, why: "Rien depuis 10 mois" },
];

/* ---------- the view, kept in the URL (ADR 0007) ---------- */

type View = "list" | "board" | "cards";
type Group = "stage" | "city";
type Sort = "last" | "name" | "total";
type Source = "all" | "atelier" | "web";
const pick = <T extends string>(v: string | null, ok: readonly T[], d: T): T => (v && (ok as readonly string[]).includes(v) ? (v as T) : d);

function useView() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const q = {
    view: pick(sp.get("view"), ["list", "board", "cards"] as const, "list"),
    group: pick(sp.get("group"), ["stage", "city"] as const, "stage"),
    sort: pick(sp.get("sort"), ["last", "name", "total"] as const, "last"),
    source: pick(sp.get("source"), ["all", "atelier", "web"] as const, "all"),
    q: sp.get("q") ?? "",
  };
  const set = useCallback(
    (patch: Partial<typeof q>) => {
      const next = new URLSearchParams(sp.toString());
      const defaults = { view: "list", group: "stage", sort: "last", source: "all", q: "" } as Record<string, string>;
      for (const [k, v] of Object.entries(patch)) {
        if (v === defaults[k]) next.delete(k);
        else next.set(k, String(v));
      }
      const s = next.toString();
      router.replace(s ? `${path}?${s}` : path, { scroll: false });
    },
    [sp, router, path],
  );
  return [q, set] as const;
}

/* ---------- words ---------- */

const MAD = new Intl.NumberFormat("fr-FR");
const money = (n: number) => (n ? `${MAD.format(n)} MAD` : "—");
function ago(d: number) {
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "hier";
  if (d < 30) return `il y a ${d} j`;
  if (d < 365) return `il y a ${Math.round(d / 30)} mois`;
  return "il y a plus d'un an";
}

function StageTag({ s }: { s: Stage }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: STAGE[s].tone }} />
      {STAGE[s].label}
    </span>
  );
}

/* ---------- layouts ---------- */

function ListView({ rows, group, open }: { rows: Client[]; group: Group; open: (c: Client) => void }) {
  const groups = groupBy(rows, group);
  const ref = useRef<HTMLTableSectionElement>(null);
  // j / k move between rows, Enter opens: the same keys on every list (CON-93)
  const onKey = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    if (!["j", "k", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    const all = Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    const n = e.key === "j" || e.key === "ArrowDown" ? Math.min(all.length - 1, i + 1) : Math.max(0, i - 1);
    all[n]?.focus();
    e.preventDefault();
  };
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
      <table className="w-full min-w-[880px] border-collapse text-sm">
        <thead className="sticky top-0 bg-[var(--color-background-surface)] text-left text-xs text-[var(--color-text-secondary)]">
          <tr className="border-b border-[var(--color-border)]">
            <th className="py-2 pr-3 pl-4 font-medium">Client</th>
            <th className="px-3 font-medium">Étape</th>
            <th className="px-3 font-medium">Dernière pièce</th>
            <th className="px-3 font-medium">Ville</th>
            <th className="px-3 text-right font-medium">Total</th>
            <th className="px-3 pr-4 text-right font-medium">Dernier contact</th>
          </tr>
        </thead>
        <tbody ref={ref} onKeyDown={onKey}>
          {groups.map(([g, cs]) => (
            <GroupRows key={g} label={g} rows={cs} open={open} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GroupRows({ label, rows, open }: { label: string; rows: Client[]; open: (c: Client) => void }) {
  return (
    <>
      <tr className="bg-[var(--color-background-muted,transparent)]">
        <th colSpan={6} scope="colgroup" className="border-b border-[var(--color-border)] py-1.5 pl-4 text-left text-[13px] font-semibold">
          {label} <span className="ml-1 font-normal text-[var(--color-text-secondary)] tabular-nums">{rows.length}</span>
        </th>
      </tr>
      {rows.map((c) => (
        <tr
          key={c.id}
          tabIndex={0}
          data-row
          onClick={() => open(c)}
          onKeyDown={(e) => e.key === "Enter" && open(c)}
          className="cursor-pointer border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]"
        >
          <td className="py-2 pr-3 pl-4">
            <span className="flex items-center gap-2.5">
              <Avatar name={c.name} size="sm" tooltip={false} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-[var(--color-text-secondary)] tabular-nums">{c.phone}</span>
              </span>
            </span>
          </td>
          <td className="px-3" title={c.why}>
            <StageTag s={c.stage} />
          </td>
          <td className="max-w-64 truncate px-3 text-[var(--color-text-secondary)]">{c.piece}</td>
          <td className="px-3 text-[var(--color-text-secondary)]">{c.city}</td>
          <td className="px-3 text-right tabular-nums">{money(c.total)}</td>
          <td className={`px-3 pr-4 text-right whitespace-nowrap ${c.stage === "relaunch" ? "font-medium text-[var(--color-text-warning)]" : "text-[var(--color-text-secondary)]"}`}>{ago(c.last)}</td>
        </tr>
      ))}
    </>
  );
}

function BoardCard({ c, open }: { c: Client; open: (c: Client) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => open(c)}
        className="group w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background-card)] p-3 text-left shadow-[var(--shadow-low)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[var(--shadow-med,var(--shadow-low))] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] motion-reduce:transition-none"
        data-card
      >
        <span className="flex items-start gap-2.5">
          <Image src={c.photo} alt="" width={40} height={40} className="size-10 flex-none rounded-md object-cover" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{c.name}</span>
            <span className="block truncate text-xs text-[var(--color-text-secondary)]">{c.piece}</span>
          </span>
        </span>
        <span className="mt-2.5 flex items-center justify-between text-xs">
          <span className={c.stage === "relaunch" ? "font-medium text-[var(--color-text-warning)]" : "text-[var(--color-text-secondary)]"}>{ago(c.last)}</span>
          <span className="tabular-nums text-[var(--color-text-secondary)]">{c.total ? money(c.total) : c.city}</span>
        </span>
      </button>
    </li>
  );
}

function BoardView({ rows, group, open, phone }: { rows: Client[]; group: Group; open: (c: Client) => void; phone: boolean }) {
  const [showIdle, setShowIdle] = useState(false);
  const idle = rows.filter((c) => c.stage === "idle").length;
  const groups = groupBy(rows, group, group === "stage").filter(([g]) => showIdle || group !== "stage" || g !== STAGE.idle.label);
  const [col, setCol] = useState(groups.find(([, cs]) => cs.length)?.[0] ?? groups[0]?.[0]);
  if (phone) {
    // a phone shows one column at a time, with a switch to pick it
    const cur = groups.find(([g]) => g === col) ?? groups[0];
    return (
      <div>
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Colonne">
          {groups.map(([g, cs]) => (
            <button
              key={g}
              role="tab"
              aria-selected={g === cur?.[0]}
              onClick={() => setCol(g)}
              className={`min-h-11 flex-none rounded-full border px-3.5 text-sm whitespace-nowrap ${g === cur?.[0] ? "border-[var(--color-text-primary)] font-semibold" : "border-[var(--color-border)] text-[var(--color-text-secondary)]"}`}
            >
              {g} <span className="tabular-nums">{cs.length}</span>
            </button>
          ))}
        </div>
        <ul className="grid gap-2">{cur?.[1].map((c) => <BoardCard key={c.id} c={c} open={open} />)}</ul>
      </div>
    );
  }
  return (
    <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 [mask-image:linear-gradient(to_right,#000_calc(100%-40px),transparent)] pr-10">
      {groups.map(([g, cs]) => {
        const st = STAGES.find((s) => s.label === g);
        return (
          <section key={g} aria-label={g} className="flex w-[232px] flex-none flex-col rounded-lg bg-[var(--color-background-muted)] p-2">
            <h3 className="flex items-center gap-2 px-1.5 pt-1 pb-2 !text-[13px] !leading-5 font-semibold">
              {st && <span aria-hidden="true" className="size-2 rounded-full" style={{ background: st.tone }} />}
              {g}
              <span className="font-normal text-[var(--color-text-secondary)] tabular-nums">{cs.length}</span>
            </h3>
            {cs.length ? (
              <ul className="grid gap-2">{cs.map((c) => <BoardCard key={c.id} c={c} open={open} />)}</ul>
            ) : (
              <p className="px-1.5 pb-2 text-xs text-[var(--color-text-secondary)]">Personne ici.</p>
            )}
          </section>
        );
      })}
      {group === "stage" && idle > 0 && (
        <button
          type="button"
          onClick={() => setShowIdle((x) => !x)}
          aria-pressed={showIdle}
          className="h-8 flex-none self-start rounded-md px-2.5 text-sm whitespace-nowrap text-[var(--color-text-secondary)] hover:bg-[var(--color-background-muted)] hover:text-[var(--color-text-primary)]"
          data-show-idle
        >
          {showIdle ? "Masquer les inactifs" : `Inactifs ${idle}`}
        </button>
      )}
    </div>
  );
}

function CardsView({ rows, open }: { rows: Client[]; open: (c: Client) => void }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {rows.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => open(c)}
            className="group block w-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-background-card)] text-left transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-low)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[var(--color-accent)] motion-reduce:transition-none"
            data-card
          >
            <span className="relative block aspect-[16/9] overflow-hidden bg-[var(--color-background-muted)] sm:aspect-[4/3]">
              <Image src={c.photo} alt="" fill sizes="(min-width: 1280px) 220px, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none" />
            </span>
            <span className="block p-3">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{c.name}</span>
                <span className="text-xs text-[var(--color-text-secondary)]">{c.city}</span>
              </span>
              <span className="mt-0.5 block truncate text-sm text-[var(--color-text-secondary)]">{c.piece}</span>
              <span className="mt-2 flex items-center justify-between">
                <StageTag s={c.stage} />
                <span className="text-xs text-[var(--color-text-secondary)]">{ago(c.last)}</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function groupBy(rows: Client[], g: Group, keepEmpty = false): [string, Client[]][] {
  if (g === "stage") {
    return STAGES.filter((s) => s.key !== "idle")
      .map((s) => [s.label, rows.filter((c) => c.stage === s.key)] as [string, Client[]])
      .concat([[STAGE.idle.label, rows.filter((c) => c.stage === "idle")]])
      .filter(([, cs]) => keepEmpty || cs.length);
  }
  const cities = [...new Set(rows.map((c) => c.city))].sort((a, b) => rows.filter((c) => c.city === b).length - rows.filter((c) => c.city === a).length);
  return cities.map((city) => [city, rows.filter((c) => c.city === city)]);
}

/* ---------- the page ---------- */

function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return phone;
}

export function ClientsPreview() {
  const [v, set] = useView();
  const phone = usePhone();
  const [opened, setOpened] = useState<Client | null>(null);

  // "/" jumps to search, as on every list (CON-93)
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === "/") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("[data-view-bar] input[type=search]")?.focus();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const rows = useMemo(() => {
    const needle = v.q.trim().toLowerCase();
    const r = CLIENTS.filter((c) => (v.source === "all" || c.source === v.source) && (!needle || `${c.name} ${c.city} ${c.piece} ${c.phone}`.toLowerCase().includes(needle)));
    const by = { last: (a: Client, b: Client) => a.last - b.last, name: (a: Client, b: Client) => a.name.localeCompare(b.name, "fr"), total: (a: Client, b: Client) => b.total - a.total }[v.sort];
    return r.sort(by);
  }, [v.q, v.source, v.sort]);

  const relaunch = CLIENTS.filter((c) => c.stage === "relaunch").length;
  const filtered = v.q !== "" || v.source !== "all";

  return (
    <>
      <PageHeader
        title="Clients"
        subtitle={`${CLIENTS.length} clients · ${relaunch} à relancer`}
        primary={<Button variant="secondary" label="Nouveau client" />}
      />

      {/* the view bar: layout, search, source, sort, group. Every choice lands in the URL */}
      <div className="mb-4 flex flex-wrap items-center gap-2" data-view-bar>
        <Segmented<View>
          label="Disposition"
          value={v.view}
          onValueChange={(view) => set({ view })}
          size="sm"
          options={[
            { value: "list", label: "Liste", icon: <List aria-hidden="true" size={16} strokeWidth={1.75} />, attrs: { "data-view": "list" } },
            { value: "board", label: "Tableau", icon: <Columns3 aria-hidden="true" size={16} strokeWidth={1.75} />, attrs: { "data-view": "board" } },
            { value: "cards", label: "Cartes", icon: <LayoutGrid aria-hidden="true" size={16} strokeWidth={1.75} />, attrs: { "data-view": "cards" } },
          ]}
        />
        <div className="order-last w-full md:order-none md:w-auto">
          <TextInput
            type="search"
            label="Rechercher un client"
            isLabelHidden
            placeholder="Nom, ville, pièce, téléphone   /"
            startIcon="search"
            value={v.q}
            onChange={(q: string) => set({ q })}
            width="min(100%, 260px)"
          />
        </div>
        <div className="flex items-center gap-2 md:ml-auto">
          <Segmented<Source>
            label="Source"
            value={v.source}
            onValueChange={(source) => set({ source })}
            size="sm"
            options={[
              { value: "all", label: "Tous" },
              { value: "atelier", label: "Atelier" },
              { value: "web", label: "Web" },
            ]}
          />
          <DisplayMenu
            sort={v.sort}
            group={v.group}
            showGroup={v.view !== "cards"}
            board={v.view === "board"}
            onSort={(sort) => set({ sort })}
            onGroup={(group) => set({ group })}
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--color-border)] px-6 py-12 text-center">
          <p className="font-medium">Aucun client ne correspond.</p>
          <button type="button" className="mt-2 text-sm text-[var(--color-text-accent)] underline-offset-2 hover:underline" onClick={() => set({ q: "", source: "all" })}>
            Effacer les filtres
          </button>
        </div>
      ) : v.view === "board" ? (
        <BoardView key={v.group + (phone ? "p" : "d")} rows={rows} group={v.group} open={setOpened} phone={phone} />
      ) : v.view === "cards" ? (
        <CardsView rows={rows} open={setOpened} />
      ) : phone ? (
        <PhoneList rows={rows} open={setOpened} />
      ) : (
        <ListView rows={rows} group={v.group} open={setOpened} />
      )}

      {filtered && rows.length > 0 && (
        <p className="mt-3 text-xs text-[var(--color-text-secondary)]">
          {rows.length} sur {CLIENTS.length}.{" "}
          <button type="button" className="underline-offset-2 hover:underline" onClick={() => set({ q: "", source: "all" })}>
            Tout afficher
          </button>
        </p>
      )}

      {opened && (
        <div role="status" className="fixed right-4 bottom-20 z-30 max-w-sm rounded-lg border border-[var(--color-border)] bg-[var(--color-background-card)] p-3 text-sm shadow-[var(--shadow-low)] md:bottom-4">
          <p className="font-medium">{opened.name}</p>
          <p className="text-[var(--color-text-secondary)]">
            <StageTag s={opened.stage} /> · {opened.why}
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">La fiche client s’ouvrira ici (CON-74).</p>
          <button type="button" className="absolute top-2 right-2 text-[var(--color-text-secondary)]" aria-label="Fermer" onClick={() => setOpened(null)}>
            <X aria-hidden="true" size={14} />
          </button>
        </div>
      )}
    </>
  );
}

/** on a phone the list becomes rows of two lines; a table does not fit 390 px */
function PhoneList({ rows, open }: { rows: Client[]; open: (c: Client) => void }) {
  return (
    <ul className="-mx-4 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
      {rows.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => open(c)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left">
            <Avatar name={c.name} size="md" tooltip={false} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate font-medium">{c.name}</span>
                <span className={`flex-none text-xs ${c.stage === "relaunch" ? "font-medium text-[var(--color-text-warning)]" : "text-[var(--color-text-secondary)]"}`}>{ago(c.last)}</span>
              </span>
              <span className="mt-0.5 flex items-center justify-between gap-2 text-sm text-[var(--color-text-secondary)]">
                <StageTag s={c.stage} />
                <span className="truncate">{c.city}</span>
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** one "Affichage" menu for sort and grouping, as in Linear: the bar stays on one line */
function DisplayMenu({ sort, group, showGroup, board, onSort, onGroup }: { sort: Sort; group: Group; showGroup: boolean; board: boolean; onSort: (s: Sort) => void; onGroup: (g: Group) => void }) {
  const sorts: { value: Sort; label: string }[] = [
    { value: "last", label: "Dernier contact" },
    { value: "name", label: "Nom" },
    { value: "total", label: "Total dépensé" },
  ];
  const groups: { value: Group; label: string }[] = [
    { value: "stage", label: "Étape" },
    { value: "city", label: "Ville" },
  ];
  return (
    <Menu>
      <MenuTrigger
        className="flex h-11 items-center gap-1.5 rounded-md border border-[var(--color-border)] px-2.5 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] md:h-8"
        aria-label="Affichage : tri et regroupement"
        data-display-menu
      >
        <SlidersHorizontal aria-hidden="true" size={15} strokeWidth={1.75} />
        <span className="hidden md:inline">Affichage</span>
      </MenuTrigger>
      <MenuContent align="end" className="w-56">
        {showGroup && (
          <>
            <MenuGroup>
              <MenuGroupLabel>{board ? "Colonnes" : "Grouper par"}</MenuGroupLabel>
              <MenuRadioGroup<Group> name="group" value={group} onValueChange={(g) => g && onGroup(g)}>
                {groups.map((o) => (
                  <MenuRadioItem key={o.value} value={o.value} label={o.label}>
                    {o.label}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuGroup>
            <MenuSeparator />
          </>
        )}
        <MenuGroup>
          <MenuGroupLabel>Trier par</MenuGroupLabel>
          <MenuRadioGroup<Sort> name="sort" value={sort} onValueChange={(x) => x && onSort(x)}>
            {sorts.map((o) => (
              <MenuRadioItem key={o.value} value={o.value} label={o.label}>
                {o.label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
