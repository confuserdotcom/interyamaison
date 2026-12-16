import { MessageCircle } from "lucide-react";
import { type T } from "@/lib/admin/i18n";
import { fr } from "@/lib/admin/i18n/core";
import { adminT } from "@/lib/admin/lang-server";
import { waDigits } from "@/lib/admin/phone";
import { formatDay } from "@/lib/admin/time";
import { type BalanceReminder, type DeliveryReminder, type ReminderKey, type VisitReminder, reminderWhatsApp, timeAt } from "@/lib/automations/reminders";
import { formatMAD } from "@/lib/money";
import { trackUrl } from "@/lib/track/messages";
import { markReminderSent } from "./actions";
import { SentButton } from "./SentButton";

/** one reminder as reminders_todo returns it (no e-mail address, only whether there is one) */
export type Todo = (BalanceReminder | DeliveryReminder | VisitReminder) & { key: ReminderKey; has_email: boolean; phone: string };

const WHAT: Record<ReminderKey, string> = { balance_reminder: fr("Solde"), delivery_reminder: fr("Livraison demain"), visit_reminder: fr("Rendez-vous demain") };

function detail(r: Todo, t: T): string {
  if (r.key === "balance_reminder") {
    const b = r as BalanceReminder;
    return b.nth === 2
      ? t("{number}, reste {amount}, second rappel", { number: b.number, amount: formatMAD(b.owed_c) })
      : t("{number}, reste {amount}", { number: b.number, amount: formatMAD(b.owed_c) });
  }
  if (r.key === "delivery_reminder") {
    const d = r as DeliveryReminder;
    return `${d.number}, ${formatDay(d.on)}${d.city ? `, ${d.city}` : ""}`;
  }
  const v = r as VisitReminder;
  return `${(v.kind === "measure" ? t("Mesures à {time}", { time: timeAt(v.starts_at) }) : t("Showroom à {time}", { time: timeAt(v.starts_at) }))}${v.number ? `, ${v.number}` : ""}`;
}

/** what the hourly job could not send: one tap opens WhatsApp with the text ready, one tap marks it sent */
export async function RemindersCard({ rows, atelier, place }: { rows: Todo[]; atelier: string; place: string | null }) {
  if (!rows.length) return null;
  const t = await adminT();
  return (
    <section className="card" aria-labelledby="t-remind" data-reminders-card={rows.length}>
      <h2 id="t-remind">{t("Rappels à envoyer")}<span className="count">{rows.length}</span></h2>
      <p className="meta">{t("Ces clients ne peuvent pas les recevoir tout seuls. Le message est prêt dans WhatsApp ; après l'envoi, touchez « Envoyé ».")}</p>
      <ul className="remind-list">
        {rows.map((r) => {
          const url = r.token ? trackUrl(r.token) : null;
          const text = reminderWhatsApp(r.key, r, { atelier, url, place });
          return (
            <li key={`${r.key}:${r.subject}`} data-reminder={r.key} data-reminder-subject={r.subject}>
              <span className="who">
                <strong>{r.client}</strong>
                <span className="meta">{t(WHAT[r.key])} : {detail(r, t)}</span>

              </span>
              <span className="remind-actions">
                <a className="btn btn-wa btn-small" href={`https://wa.me/${waDigits(r.phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" data-reminder-wa>
                  <MessageCircle aria-hidden="true" strokeWidth={1.75} />
                  WhatsApp
                </a>
                <form action={markReminderSent}>
                  <input type="hidden" name="key" value={r.key} />
                  <input type="hidden" name="subject" value={r.subject} />
                  <SentButton />
                </form>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

