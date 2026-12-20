"use client";
import { ArrowRight, CircleCheck, Circle, CircleHelp, Compass, PartyPopper, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/app/admin/Providers";
import { toast } from "@/components/admin/ui";
import { metaLook, primaryLook, quietLook } from "@/components/admin/ui/looks";
import { cn } from "@/lib/admin/cn";
import type { Guide } from "@/lib/admin/guide";
import { saveGuideHidden } from "@/lib/admin/prefsActions";
import { openHelp, openTour } from "./aide/Help";

const icon = cn(quietLook, "min-w-11 px-0 md:min-w-9");

/**
 * The set-up guide on Aujourd'hui (CON-310, step 2): how far along the person is, then each task with
 * why it matters, one button to where it is done and "Comment faire" for its help article. Done tasks
 * stay in the list, ticked, so the progress reads as progress. It can be hidden, with Undo, and brought
 * back from the Aide page.
 */
export function GuideCard({ guide, toured }: { guide: Guide; toured: boolean }) {
  const t = useT();
  const lang = t.lang;
  const router = useRouter();
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  const all = guide.done === guide.total;
  const pct = Math.round((guide.done / guide.total) * 100);

  const hide = () => start(async () => {
    setGone(true);
    const r = await saveGuideHidden(true).catch(() => ({ ok: false }));
    if (!r.ok) { setGone(false); toast.error(t("Le guide n'a pas pu être masqué. Réessayez.")); return; }
    toast(t("Guide masqué. Il reste dans l'aide."), { action: { label: t("Annuler"), onAction: () => { void saveGuideHidden(false).then(() => { setGone(false); router.refresh(); }); } } });
  });
  if (gone) return null;

  return (
    <section aria-labelledby="guide-title" className="flex flex-col gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background-card)] p-4 shadow-[var(--shadow-card)] sm:p-5" data-guide={guide.done} data-guide-total={guide.total}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="guide-title" className="text-base font-semibold">{all ? guide.finished[lang] : guide.title[lang]}</h2>
          <p className={metaLook} data-guide-count>
            {all ? t("Tout est fait. Le guide peut partir : il reste dans l'aide.") : t("{done} sur {total} faits", { done: guide.done, total: guide.total })}
          </p>
        </div>
        {!toured && (
          <button type="button" className={cn(quietLook, "gap-1.5 max-sm:hidden")} onClick={() => openTour()} data-guide-tour>
            <Compass aria-hidden="true" size={16} strokeWidth={1.75} />{t("Faire le tour (1 min)")}
          </button>
        )}
        <button type="button" className={icon} aria-label={t("Masquer le guide")} onClick={hide} disabled={pending} data-guide-hide>
          <X aria-hidden="true" size={16} strokeWidth={1.75} />
        </button>
      </div>
      <div
        role="progressbar" aria-label={t("Avancement")} aria-valuemin={0} aria-valuemax={guide.total} aria-valuenow={guide.done}
        aria-valuetext={t("{done} sur {total} faits", { done: guide.done, total: guide.total })}
        className="h-1.5 overflow-hidden rounded-full bg-[var(--color-background-muted)]"
      >
        <div className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${pct}%` }} />
      </div>

      {all ? (
        <p className="flex items-center gap-2 text-sm" data-guide-done>
          <PartyPopper aria-hidden="true" size={18} strokeWidth={1.75} className="shrink-0 text-[var(--color-icon-success)]" />
          {t("Merci. Les fiches d'aide restent à un clic, avec le point d'interrogation en haut.")}
        </p>
      ) : (
        <ol className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] p-0">
          {guide.rows.map((r) => {
            const next = r.id === guide.next;
            return (
              <li key={r.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4" data-guide-task={r.id} data-done={r.done || undefined}>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {r.done
                    ? <CircleCheck aria-hidden="true" size={20} strokeWidth={2} className="mt-0.5 shrink-0 text-[var(--color-icon-success)]" />
                    : <Circle aria-hidden="true" size={20} strokeWidth={1.5} className="mt-0.5 shrink-0 text-[var(--color-text-secondary)]" />}
                  <div className="min-w-0">
                    <p className={cn("text-sm font-medium", r.done && "text-[var(--color-text-secondary)] line-through decoration-1")}>
                      {r.title[lang]}<span className="sr-only">{r.done ? `, ${t("fait")}` : `, ${t("à faire")}`}</span>
                    </p>
                    {!r.done && <p className={metaLook}>{r.why[lang]}</p>}
                  </div>
                </div>
                {!r.done && (
                  <div className="flex shrink-0 gap-2 ps-8 sm:ps-0 max-sm:[&>*]:flex-1">
                    {r.help && (
                      <button type="button" className={cn(quietLook, "gap-1.5")} onClick={() => openHelp(r.help)} data-guide-help={r.help}>
                        <CircleHelp aria-hidden="true" size={16} strokeWidth={1.75} />{t("Comment faire")}
                      </button>
                    )}
                    <Link href={r.href} className={cn(next ? primaryLook : quietLook, "gap-1.5")} data-guide-go={r.id}>
                      {t("Commencer")}<ArrowRight aria-hidden="true" size={16} strokeWidth={1.75} />
                      <span className="sr-only">: {r.title[lang]}</span>
                    </Link>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
