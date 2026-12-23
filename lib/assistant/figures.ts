import { type T, frT } from "@/lib/admin/i18n/core";
import type { AdminLang } from "@/lib/admin/lang";
import type { PushPayload } from "@/lib/integrations/push";
import { formatMAD, parseMAD } from "@/lib/money";

/**
 * What the assistant costs, as the owner reads it, and the three alerts (CON-341). Pure: the page
 * (Réglages, Assistant) and the hourly check both use it on what `assistant_figures()` answers.
 * Costs are microusd: whole millionths of a dollar, as in lib/ai/cost.ts.
 */
type Tokens = { calls: number; prompt: number; read: number };
export type Figures = {
  /** today in Oujda, `2026-12-23` */
  day: string;
  today: { cost: number; calls: number };
  month: { cost: number; calls: number };
  /** the last 30 days, today last, days without use included */
  days: { day: string; cost: number }[];
  /** this month, dearest first; no id or name for someone whose account is gone */
  people: { id: string | null; name: string | null; today: number; month: number }[];
  /** the last 30 days; one task is one conversation */
  tasks: { count: number; median: number | null; p90: number | null };
  /** the dearest tasks that moved today or yesterday */
  recent: { id: string; at: string; cost: number; who: string | null }[];
  /** the last 30 days */
  cache: Tokens;
  yesterday: Tokens & { day: string };
};
export type Settings = { person_day_cents: number; company_day_cents: number; month_cents: number; mad_per_usd_c: number };

/** one US cent in microusd */
export const CENT = 10_000;

const comma = (n: number, lang: AdminLang) => (lang === "fr" ? n.toFixed(2).replace(".", ",") : n.toFixed(2));

/** `1,23 $`, `$1.23`; a cost under a cent says so instead of showing zero */
export function dollars(micro: number, lang: AdminLang): string {
  const small = micro > 0 && micro < CENT;
  const n = comma(small ? 0.01 : micro / 1_000_000, lang);
  // no line break inside an amount
  return `${small ? "<\u00a0" : ""}${lang === "fr" ? `${n}\u00a0$` : `$${n}`}`;
}

/** the same in dirhams, at the owner's rate */
export function inMad(micro: number, madPerUsdC: number): string {
  const c = Math.round((micro * madPerUsdC) / 1_000_000);
  return micro > 0 && c === 0 ? "<\u00a00,01\u00a0MAD" : formatMAD(c);
}

/** the part of the prompts read back from the cache, 0 to 1; null when nothing was sent */
export const hitRate = (t: Tokens): number | null => (t.prompt > 0 ? t.read / t.prompt : null);
export const percent = (part: number, whole = 1) => Math.floor((part / whole) * 100);

export const CACHE_FLOOR = 0.8;
/** a quiet day proves nothing: the first call of every task writes the cache instead of reading it */
const CACHE_MIN_CALLS = 20;
const TASK_TIMES = 3;
/** below this many tasks, the median is not yet what a task usually costs */
const TASK_MIN = 10;
/** ten cents: three times almost nothing is still almost nothing */
const TASK_FLOOR = 10 * CENT;
const MONTH_WARN = 0.8;

/** what a task may cost before it is worth a look; null until there are enough tasks to compare */
export const taskLimit = (t: Figures["tasks"]): number | null =>
  t.median !== null && t.count >= TASK_MIN ? Math.max(t.median * TASK_TIMES, TASK_FLOOR) : null;

/** `subject`: what the ledger remembers, so each alert is sent once */
export type CostAlert = { subject: string; text: (t: T) => string };

export function alertsOf(f: Figures, s: Settings): CostAlert[] {
  const out: CostAlert[] = [];
  const budget = s.month_cents * CENT;
  if (f.month.cost >= budget * MONTH_WARN) {
    out.push({
      subject: `month:${f.day.slice(0, 7)}`,
      text: (t) => t("{pct} % du budget du mois est dépensé ({spent} sur {budget}).", { pct: percent(f.month.cost, budget), spent: dollars(f.month.cost, t.lang), budget: dollars(budget, t.lang) }),
    });
  }
  const rate = hitRate(f.yesterday);
  if (rate !== null && f.yesterday.calls >= CACHE_MIN_CALLS && rate < CACHE_FLOOR) {
    out.push({
      subject: `cache:${f.yesterday.day}`,
      text: (t) => t("Hier, l'assistant n'a repris que {pct} % de ce qu'il avait déjà lu, au lieu de 80 % au moins : chaque question coûte plus cher. À signaler au développeur.", { pct: percent(rate) }),
    });
  }
  const limit = taskLimit(f.tasks);
  if (limit !== null) {
    for (const r of f.recent.filter((x) => x.cost > limit)) {
      out.push({
        subject: `task:${r.id}`,
        text: (t) => t("Une tâche de {who} a coûté {cost}, plus de 3 fois le coût habituel ({median}).", { who: r.who ?? t("un ancien membre"), cost: dollars(r.cost, t.lang), median: dollars(f.tasks.median!, t.lang) }),
      });
    }
  }
  return out;
}

/** the alerts as the page shows them: the dearest task speaks for the others, so ten tasks are one line */
export function alertLines(list: CostAlert[], t: T): { kind: string; text: string }[] {
  const tasks = list.filter((a) => a.subject.startsWith("task:"));
  const more = tasks.length - 1;
  return list.filter((a) => !tasks.includes(a) || a === tasks[0]).map((a) => ({
    kind: a.subject.split(":")[0],
    text: a === tasks[0] && more > 0 ? `${a.text(t)} ${t.n(more, "{n} autre tâche aussi.", "{n} autres tâches aussi.")}` : a.text(t),
  }));
}

/** one notification for everything found in this run */
export const alertPush = (list: CostAlert[]): PushPayload => ({
  title: "Coût de l'assistant",
  body: list.length === 1 ? list[0].text(frT) : `${list.length} points à regarder`,
  url: "/admin/settings/assistant", tag: "assistant-cost",
});

export type SettingsField = "person" | "company" | "month" | "rate";
/** field of the form, column it fills, and the range the database accepts, in hundredths */
const FIELDS = {
  person: { col: "person_day_cents", min: 0, max: 100_000 },
  company: { col: "company_day_cents", min: 0, max: 100_000 },
  month: { col: "month_cents", min: 100, max: 1_000_000 },
  rate: { col: "mad_per_usd_c", min: 100, max: 10_000 },
} as const satisfies Record<SettingsField, { col: keyof Settings; min: number; max: number }>;

export function readSettings(form: FormData, t: T = frT): { ok: true; value: Settings } | { ok: false; errors: Partial<Record<SettingsField, string>> } {
  const errors: Partial<Record<SettingsField, string>> = {};
  const value = {} as Settings;
  for (const [name, f] of Object.entries(FIELDS) as [SettingsField, (typeof FIELDS)[SettingsField]][]) {
    // read digit by digit into hundredths, never through a float
    const n = parseMAD(String(form.get(name) ?? ""));
    if (n === null || n < f.min || n > f.max) errors[name] = t("Un montant entre {min} et {max}.", { min: f.min / 100, max: f.max / 100 });
    else value[f.col] = n;
  }
  if (!errors.person && !errors.company && value.person_day_cents > value.company_day_cents) errors.person = t("L'atelier entier s'arrête avant : mettez au plus le montant de l'atelier.");
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

