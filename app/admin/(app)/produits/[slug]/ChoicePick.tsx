"use client";
import { X } from "lucide-react";
import { useT } from "@/app/admin/Providers";
import { fieldLook, invalidLook, quietLook } from "@/components/admin/ui";
import { cn } from "@/lib/admin/cn";
import type { RefPair, RuleTarget } from "./draft";

const icon = cn(quietLook, "min-w-11 px-0 md:min-w-9");
const pick = cn(fieldLook, invalidLook, "w-auto min-w-0 max-w-full");
export const wordLook = "text-sm font-medium text-[var(--color-text-secondary)]";

/** a choice's name in the page's language: "Taille", "Finition" or the option's own name */
export function useChoiceNames() {
  const t = useT();
  const lang = (x: { fr: string; en: string }) => (t.lang === "en" ? x.en.trim() || x.fr.trim() : x.fr.trim());
  const dimName = (x: RuleTarget) => (x.on === "size" ? t("Taille") : x.on === "finish" ? t("Finition") : lang(x.group!) || t("Option sans nom"));
  return { lang, dimName };
}

/**
 * One "choice is value" pair: two pickers over this product's own rows (CON-170), used by the
 * rules and by the pictures. A row removed since, or a code no row has, stays visible as
 * "(n’existe plus)" until it is changed, so nothing is dropped behind the person's back.
 */
export function ChoicePick({ p, targets, taken, which, joiner, verb, onSet, onDrop }: {
  p: RefPair; targets: RuleTarget[];
  /** a choice another pair already uses, offered but disabled */
  taken: (on: string) => boolean;
  /** what the pickers belong to, for a screen reader: "Si", "Photo 2" */
  which: string;
  /** the word before every pair but the first: "et", "ni" */
  joiner?: string;
  verb: string;
  onSet: (x: Partial<RefPair>) => void;
  onDrop?: () => void;
}) {
  const t = useT();
  const { lang, dimName } = useChoiceNames();
  const target = targets.find((x) => x.on === p.on);
  const gone = p.on.startsWith("=") || (!!p.on && !target);
  const staleValue = p.v && !target?.values.some((x) => x.row.key === p.v);
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2" data-pair={p.key}>
      {joiner && <span className={wordLook}>{joiner}</span>}
      <select value={p.on} className={pick} aria-label={t("{side} : le choix", { side: which })} data-pair-on onChange={(e) => onSet({ on: e.target.value, v: "" })}>
        {!p.on && <option value="">{t("Choisir…")}</option>}
        {gone && <option value={p.on}>{t("{code} (n’existe plus)", { code: p.on.replace(/^=/, "") })}</option>}
        {targets.map((x) => <option key={x.on} value={x.on} disabled={x.on !== p.on && taken(x.on)}>{dimName(x)}</option>)}
      </select>
      <span className={wordLook}>{verb}</span>
      <select value={p.v} className={pick} aria-label={t("{side} : la valeur", { side: which })} disabled={!target} data-pair-v onChange={(e) => onSet({ v: e.target.value })}>
        {!p.v && <option value="">{t("Choisir…")}</option>}
        {staleValue && <option value={p.v}>{t("{code} (n’existe plus)", { code: p.v.replace(/^=/, "") })}</option>}
        {target?.values.map((x) => <option key={x.row.key} value={x.row.key}>{lang(x.row) || x.code}</option>)}
      </select>
      {onDrop && <button type="button" className={icon} aria-label={t("Retirer ce choix")} onClick={onDrop} data-drop-pair><X aria-hidden size={16} strokeWidth={1.75} /></button>}
    </span>
  );
}
