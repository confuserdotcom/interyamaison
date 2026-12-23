"use client";
import { ArrowUpRight, ChevronRight, LoaderCircle, RotateCw, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/app/admin/Providers";
import { linkLook, metaLook, quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import { READINGS, TITLE, recordLines, recordName, recordRef, recordStatus, rowView } from "@/lib/admin/assistant/cards";
import type { Card } from "@/lib/admin/assistant/core";
import type { Part } from "@/lib/admin/assistant/panel";
import type { Refused } from "@/lib/admin/assistant/tools";
import { readCard } from "./actions";

const box = "overflow-hidden rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)]";
const foot = "flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-[var(--color-border)] px-3 text-sm font-medium hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)] disabled:opacity-60 md:min-h-9";
/** rows shown before "show the others": the answer above must stay in sight */
const FEW = 5;

type ListCard = Extract<Card, { type: "list" }>;

function Pill({ children, late }: { children: string; late?: boolean }) {
  return <span className={cn("inline-flex min-h-[22px] shrink-0 items-center rounded-full bg-[var(--color-background-muted)] px-2 text-[0.8125rem] font-medium", late && "bg-[var(--color-error-muted)] text-[var(--color-text-error)]")}>{children}</span>;
}

/** rows of one kind: a few facts each, the whole row opens the record; more rows come from the command, not the model */
function List({ card: first, tool, input, onGo }: { card: ListCard; tool: string; input: unknown; onGo?: () => void }) {
  const t = useT();
  const [card, setCard] = useState(first);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = t(TITLE[card.kind] ?? card.title);
  const shown = all ? card.rows : card.rows.slice(0, FEW);
  const hidden = card.rows.length - shown.length;

  async function more() {
    setBusy(true); setError(undefined);
    const r = await readCard(tool, { ...(input as object), cursor: card.next }).catch(() => null);
    setBusy(false);
    if (r?.card?.type !== "list") return setError(r?.error ?? "La lecture n'a pas abouti. Réessayez.");
    const next = r.card;
    setAll(true);
    setCard((c) => ({ ...next, rows: [...c.rows, ...next.rows] }));
  }

  return (
    <section className={box} aria-label={title} data-assistant-card="list" data-kind={card.kind}>
      <header className="flex items-baseline justify-between gap-3 px-3 pt-2.5 pb-1.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className={cn(metaLook, "tabular-nums")} data-assistant-total={card.total}>{t.n(card.total, "{n} en tout", "{n} en tout")}</span>
      </header>
      {card.rows.length === 0 ? (
        <p className={cn(metaLook, "px-3 pb-3")} data-assistant-none>{t("Rien à afficher ici.")}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {shown.map((r, i) => {
            const v = rowView(card, r, t);
            return (
              <li key={`${v.key}-${i}`} className="border-t border-[var(--color-border)]">
                <Link href={v.href} onClick={onGo} className="flex min-h-14 items-center gap-2 px-3 py-2 text-[var(--color-text-primary)] no-underline hover:bg-[var(--color-overlay-hover)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-accent)]" data-assistant-row>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold">{v.name}</span>
                      {v.status && <Pill late={v.late}>{v.status}</Pill>}
                    </span>
                    {(v.ref || v.facts.length > 0) && (
                      <span className={cn(metaLook, "flex flex-wrap gap-x-3 tabular-nums")}>
                        {v.ref && <span>{v.ref}</span>}
                        {v.facts.map((f) => <span key={f} className="min-w-0 break-words">{f}</span>)}
                      </span>
                    )}
                  </span>
                  <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-[var(--color-text-secondary)]" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="border-t border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-text-error)]">{t(error)}</p>}
      {hidden > 0 ? (
        <button type="button" className={foot} onClick={() => setAll(true)} data-assistant-all>{t.n(hidden, "Afficher l'autre", "Afficher les {n} autres")}</button>
      ) : card.next !== null && (
        <button type="button" className={foot} onClick={() => void more()} disabled={busy} aria-busy={busy} data-assistant-more>
          {busy && <LoaderCircle aria-hidden="true" size={16} className="animate-spin motion-reduce:animate-none" />}{t("Voir la suite")}
        </button>
      )}
    </section>
  );
}

function Record({ card, onGo }: { card: Extract<Card, { type: "record" }>; onGo?: () => void }) {
  const t = useT();
  const name = recordName(card), ref = recordRef(card), status = recordStatus(card, t);
  return (
    <section className={box} aria-label={`${t(TITLE[card.kind])}, ${name}`} data-assistant-card="record" data-kind={card.kind}>
      <header className="flex items-start justify-between gap-2 px-3 pt-2.5">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold break-words">{name}</h3>
          <p className={cn(metaLook, "tabular-nums")}>{ref ?? t(TITLE[card.kind])}</p>
        </div>
        {status && <Pill>{status}</Pill>}
      </header>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-3 py-2.5 text-sm">
        {recordLines(card, t).map((l) => (
          <div key={l.label} className="contents">
            <dt className="text-[var(--color-text-secondary)]">{l.label}</dt>
            <dd className="m-0 min-w-0 text-end break-words tabular-nums">{l.value}</dd>
          </div>
        ))}
      </dl>
      <Link href={card.href} onClick={onGo} className={cn(foot, "text-[var(--color-text-primary)] no-underline")} data-assistant-open>{t("Ouvrir la fiche")}<ArrowUpRight aria-hidden="true" size={16} strokeWidth={1.75} /></Link>
    </section>
  );
}

const GO = { login: "/admin/login", mfa: "/admin/mfa", "mfa-setup": "/admin/mfa/setup" } as Record<string, string>;

function RefusalCard({ refused, onGo }: { refused: Refused; onGo?: () => void }) {
  const t = useT();
  const words = {
    reads_only: t("L'assistant peut seulement lire pour le moment. Faites ce changement sur la page."),
    denied: t("Votre rôle ne le permet pas."),
    login: t("Session expirée. Reconnectez-vous."),
    mfa: t("Entrez d'abord votre code à 6 chiffres."),
    "mfa-setup": t("Activez d'abord la connexion en deux étapes."),
  } satisfies { [K in Refused["why"]]: string };
  const href = refused.href ?? GO[refused.why];
  return (
    <section className={cn(box, "flex gap-2.5 p-3")} aria-label={t("Non fait")} data-assistant-card="refused" data-why={refused.why}>
      <ShieldAlert aria-hidden="true" size={18} strokeWidth={1.75} className="mt-0.5 shrink-0 text-[var(--color-text-secondary)]" />
      <div className="min-w-0 text-sm">
        <h3 className="text-sm font-semibold">{t("Non fait : {what}", { what: t(refused.what) })}</h3>
        <p className={metaLook}>{words[refused.why]}</p>
        {href && <Link href={href} onClick={onGo} className={cn(linkLook, "inline-flex min-h-11 items-center md:min-h-8")} data-assistant-place>{t("Ouvrir la page")}</Link>}
      </div>
    </section>
  );
}

/** what one tool call shows: its rows, a refusal, that it is reading, or a way to read it again */
export function ToolPart({ part, onGo }: { part: Extract<Part, { type: "tool" }>; onGo?: () => void }) {
  const t = useT();
  const [again, setAgain] = useState<{ card?: Card; busy?: boolean; error?: string }>({});
  const card = part.card ?? again.card;
  if (part.refused) return <RefusalCard refused={part.refused} onGo={onGo} />;
  if (card?.type === "list") return <List card={card} tool={part.name} input={part.input} onGo={onGo} />;
  if (card) return <Record card={card} onGo={onGo} />;
  if (part.state === "running") {
    return <p className={cn(metaLook, "flex items-center gap-2")} data-assistant-reading><LoaderCircle aria-hidden="true" size={14} className="animate-spin motion-reduce:animate-none" />{t("Lecture en cours…")}</p>;
  }
  // a failed reading: the assistant says it in words, there is nothing to draw
  if (part.state === "failed" || !READINGS.has(part.name)) return null;
  const kind = (part.input as { kind?: string } | undefined)?.kind;
  const what = t(TITLE[part.name === "find" ? "search" : part.name === "today" ? "today" : kind ?? "search"] ?? "Résultats");
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" className={quietLook} disabled={again.busy} aria-busy={again.busy} data-assistant-again
        onClick={async () => { setAgain({ busy: true }); setAgain(await readCard(part.name, part.input).catch(() => ({ error: "La lecture n'a pas abouti. Réessayez." }))); }}>
        <RotateCw aria-hidden="true" size={16} strokeWidth={1.75} />{t("Relire maintenant : {what}", { what })}
      </button>
      {again.error && <p role="alert" className="text-sm text-[var(--color-text-error)]">{t(again.error)}</p>}
    </div>
  );
}
