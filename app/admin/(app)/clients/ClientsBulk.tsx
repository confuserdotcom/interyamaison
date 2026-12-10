"use client";

import { useState } from "react";
import { Download, MessageCircle } from "lucide-react";
import { quietLook, SelectionBar, Sheet, toast } from "@/components/admin/ui";
import { toCsv } from "@/lib/admin/csv";
import { customerWhatsApp } from "@/lib/admin/orders";
import { formatPhone } from "@/lib/admin/phone";
import { STAGE_LABEL } from "@/lib/clients/stage";
import type { ClientItem } from "./ClientsView";
import type { Lang } from "./spec";

const T = {
  fr: {
    csv: "Exporter CSV",
    exported: (n: number) => `${n} fiche${n > 1 ? "s" : ""} exportée${n > 1 ? "s" : ""}`,
    nudge: "Relancer",
    nudgeTitle: (n: number) => `Relancer ${n} client${n > 1 ? "s" : ""}`,
    nudgeHint: "Chaque lien ouvre WhatsApp avec un message prêt. Rien ne part tant que vous n'appuyez pas sur Envoyer dans WhatsApp.",
    noPhone: "Pas de téléphone",
    open: "Ouvrir WhatsApp",
    message: (name: string) => `Bonjour ${name}, c'est Interya. Je reviens vers vous pour votre projet : avez-vous pu y réfléchir ? Je reste disponible pour toute question.`,
    headers: ["Nom", "Téléphone", "E-mail", "Ville", "Type", "Étape", "Dernière pièce", "Total dépensé (MAD)", "Dernier contact"],
    pro: "Pro",
    private: "Particulier",
    file: "clients",
  },
  en: {
    csv: "Export CSV",
    exported: (n: number) => `${n} file${n > 1 ? "s" : ""} exported`,
    nudge: "Follow up",
    nudgeTitle: (n: number) => `Follow up ${n} client${n > 1 ? "s" : ""}`,
    nudgeHint: "Each link opens WhatsApp with a message ready. Nothing goes out until you press Send in WhatsApp.",
    noPhone: "No phone",
    open: "Open WhatsApp",
    // the client reads French: the draft stays in French whatever the staff's language
    message: (name: string) => `Bonjour ${name}, c'est Interya. Je reviens vers vous pour votre projet : avez-vous pu y réfléchir ? Je reste disponible pour toute question.`,
    headers: ["Name", "Phone", "E-mail", "City", "Kind", "Stage", "Last piece", "Total spent (MAD)", "Last contact"],
    pro: "Pro",
    private: "Private",
    file: "clients",
  },
} as const;

/** a file saved by the browser: the list is already on the page, so nothing goes back to the server */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * What the team can do with several ticked clients (CON-92): take them to a spreadsheet, or follow
 * them up one by one on WhatsApp. Following up only prepares drafts; sending stays a person's tap.
 */
export function ClientsBulk({ chosen, onClear, lang }: { chosen: ClientItem[]; onClear: () => void; lang: Lang }) {
  const t = T[lang];
  const [nudging, setNudging] = useState(false);

  const exportCsv = () => {
    const rows = chosen.map((c) => [
      c.name,
      c.phone,
      c.email,
      c.city,
      c.kind === "pro" ? t.pro : t.private,
      STAGE_LABEL[c.stage][lang],
      c.piece,
      c.spent,
      c.lastAt.slice(0, 10),
    ]);
    download(`${t.file}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(t.headers, rows));
    toast(t.exported(chosen.length));
  };

  return (
    <>
      <SelectionBar count={chosen.length} onClear={onClear} lang={lang}>
        <button type="button" className={quietLook} onClick={exportCsv} data-bulk-csv>
          <Download aria-hidden="true" size={16} />
          {t.csv}
        </button>
        <button type="button" className={quietLook} onClick={() => setNudging(true)} data-bulk-nudge>
          <MessageCircle aria-hidden="true" size={16} />
          {t.nudge}
        </button>
      </SelectionBar>
      <Sheet open={nudging} onOpenChange={setNudging} title={t.nudgeTitle(chosen.length)}>
        <p className="text-sm text-[var(--color-text-secondary)]">{t.nudgeHint}</p>
        <ul className="flex flex-col divide-y divide-[var(--color-border)]" data-nudge-list>
          {chosen.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-[var(--color-text-secondary)] tabular-nums">{c.phone ? formatPhone(c.phone) : t.noPhone}</span>
              </span>
              {c.phone && (
                <a className={quietLook} href={customerWhatsApp(c.phone, t.message(c.name.split(" ")[0]))} target="_blank" rel="noopener noreferrer" data-nudge-link>
                  {t.open}
                </a>
              )}
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
