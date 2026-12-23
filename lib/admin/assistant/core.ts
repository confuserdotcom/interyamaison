import "server-only";
import { z } from "zod";
import { type AnyCommand, type Ctx, type Outcome, command } from "@/lib/admin/commands/types";
import { previewOf } from "@/lib/admin/commands/execute";
import { VIAS } from "@/lib/admin/history";
import { frT } from "@/lib/admin/i18n/core";
import { CAPS, ROLE_LABEL, needsMfa } from "@/lib/admin/permissions/matrix";
import { searchAll } from "@/lib/admin/search/server";
import { localToUtc, todayLocal, formatDateTime } from "@/lib/admin/time";
import { loadToday } from "@/lib/admin/todayLoad";
import { gate } from "@/lib/auth/access";
import { scrubText } from "@/lib/observability/scrub";
import { addDays } from "@/lib/visits/plan";
import { KINDS, type KindName, RECORDS, type RecordKind } from "./records";
import { MAX_ROWS, cell, fit, fromClient, rowsText } from "./text";

/**
 * The tools the assistant always has loaded (CON-334, ADR 0030). They are commands like the others,
 * so `execute` checks the person and the input the same way, but they only exist for a model: a
 * screen has its own lists. All of them only read.
 *
 * Each answers twice: `text`, the few words the model reads, and `card`, the same facts as data, so
 * the panel draws them and the model never has to retype a table (CON-335).
 */

export type Card =
  | { type: "list"; kind: string; title: string; heads: string[]; rows: { ref: string; href: string; cells: string[] }[]; total: number; next: number | null }
  | { type: "record"; kind: KindName; ref: string; href: string; lines: [label: string, value: string][] };
export type Told = { text: string; card?: Card };

const told = (text: string, card?: Card): Outcome<Told> => ({ ok: true, value: { text, card } });
const FAILED = { ok: false as const, failed: "The database did not answer. Safe to try again." };
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const REF = z.string().trim().min(1).max(120);
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** the record's own capability, on top of the tool's: a refusal says so instead of "nothing found" */
function closed(ctx: Ctx, kind: KindName): { ok: false; refused: "login" | "denied" | "mfa" | "mfa-setup" } | null {
  const g = gate(ctx.staff, RECORDS[kind].cap, ctx.aal);
  return g === "ok" ? null : { ok: false, refused: g };
}

// the table comes from RECORDS, never from the model; the query builder needs one name to type itself
const read = (ctx: Ctx, k: RecordKind) => ctx.sb.from(k.from as "order_list");

/** one record by the reference people use, or null; an id column is only asked for something shaped like an id */
async function one(ctx: Ctx, kind: KindName, ref: string) {
  const k: RecordKind = RECORDS[kind];
  if (k.key === "id" && !UUID.test(ref)) return { row: null, failed: false };
  const { data, error } = await read(ctx, k).select(k.cols).eq(k.key as "id", ref).limit(1);
  return { row: (data as unknown as Record<string, unknown>[] | null)?.[0] ?? null, failed: !!error };
}

const find = command<{ query: string }, Told>({
  name: "assistant.find", cap: "team", rung: "read",
  label: { fr: "Chercher partout", en: "Search everywhere" },
  input: z.object({ query: z.string().trim().min(2).max(100).describe("A name, a number such as C-2026-0012, a city, or a phone number.") }),
  async run(ctx, { query }) {
    const { hits, failed } = await searchAll(ctx.staff!.role, query, MAX_ROWS, ctx.sb);
    if (failed) return FAILED;
    // a client's or a supplier's `ref` is their phone number, a material's its variant: `get` needs the id
    const refOf = (h: (typeof hits)[number]) => (h.kind === "client" || h.kind === "supplier" || h.kind === "material" ? h.id : h.ref);
    const rows = hits.map((h) => ({ ref: refOf(h), href: h.href, cells: [h.kind, refOf(h), cell(h.title), cell(h.subtitle, 40), h.status ?? ""] }));
    const heads = ["kind", "ref", "name", "detail", "status"];
    const r = rowsText({ title: "Search", heads, rows: rows.map((x) => x.cells), from: 0, total: rows.length });
    // the search has no next page: say how to narrow instead of offering a cursor
    const text = r.next === null ? r.text : r.text.replace(/ more: ask again.*$/, " more: search something more precise.");
    return told(text, { type: "list", kind: "search", title: "Search", heads, rows: rows.slice(0, r.shown), total: rows.length, next: null });
  },
});

const get = command<{ kind: KindName; ref: string }, Told>({
  name: "assistant.get", cap: "team", rung: "read",
  label: { fr: "Lire une fiche", en: "Read one record" },
  input: z.object({ kind: z.enum(KINDS), ref: REF.describe("The ref column of find or list.") }),
  async run(ctx, { kind, ref }) {
    const no = closed(ctx, kind);
    if (no) return no;
    const k: RecordKind = RECORDS[kind];
    const { row, failed } = await one(ctx, kind, ref);
    if (failed) return FAILED;
    if (!row) return { ok: false, invalid: `No ${kind} with this ref. Use find or list to get the right one.` };
    const cells = k.cells(row);
    const lines = [...k.heads.map((h, i): [string, string] => [h, cells[i]]), ...(k.more ? await k.more(ctx, row) : [])].filter(([, v]) => v !== "");
    return told(fit(`${k.title}\n${lines.map(([l, v]) => `${l}: ${v}`).join("\n")}`, "The record's screen has the rest."), { type: "record", kind, ref: cells[0], href: k.href(row), lines });
  },
});

type ListInput = { kind: KindName; status?: string; late?: boolean; search?: string; date?: "created" | "due"; from?: string; to?: string; cursor?: number };
const statuses = KINDS.flatMap((n) => { const k: RecordKind = RECORDS[n]; return k.status ? [`${n}: ${Object.keys(k.status.labels).join(", ")}`] : []; }).join("; ");
const having = (what: "due" | "late") => KINDS.filter((n) => (RECORDS[n] as RecordKind)[what]).join(", ");

const list = command<ListInput, Told>({
  name: "assistant.list", cap: "team", rung: "read",
  label: { fr: "Lister et compter", en: "List and count" },
  input: z.object({
    kind: z.enum(KINDS),
    status: z.string().max(40).optional().describe(`One state. ${statuses}.`),
    late: z.boolean().optional().describe(`Only what is past its date and not finished. For: ${having("late")}.`),
    search: z.string().trim().min(2).max(60).optional().describe("Words in the name, number or city."),
    date: z.enum(["created", "due"]).optional().describe(`Which date from and to are about; created if left out. due is for: ${having("due")}.`),
    from: DAY.optional().describe("First day, included, YYYY-MM-DD."),
    to: DAY.optional().describe("Last day, included, YYYY-MM-DD."),
    cursor: z.number().int().min(0).max(100_000).optional().describe("Where to go on, as the previous result said."),
  }),
  async run(ctx, i) {
    const no = closed(ctx, i.kind);
    if (no) return no;
    const k: RecordKind = RECORDS[i.kind];
    const start = i.cursor ?? 0;
    let q = read(ctx, k).select(k.cols, { count: "exact" });
    if (i.status !== undefined) {
      if (!k.status || !Object.hasOwn(k.status.labels, i.status)) return { ok: false, invalid: `${i.kind} has no status "${cell(i.status)}". ${k.status ? `It has: ${Object.keys(k.status.labels).join(", ")}.` : ""}` };
      q = q.eq(k.status.column as "id", i.status);
    }
    const instant = (c: string) => c.endsWith("_at");
    if (i.late) {
      if (!k.due || !k.late || !k.status) return { ok: false, invalid: `late does not apply to ${i.kind}. It is for: ${having("late")}.` };
      const today = todayLocal();
      q = q.in(k.status.column as "id", k.late).lt(k.due as "id", instant(k.due) ? new Date().toISOString() : today);
    }
    if (i.from || i.to) {
      const col = i.date === "due" ? k.due : k.created;
      if (!col) return { ok: false, invalid: `${i.kind} has no ${i.date ?? "created"} date to filter on.` };
      // a day is a day in Oujda, so an instant is compared with that day's own start and end
      const at = (d: string) => (instant(col) ? localToUtc(`${d}T00:00`)?.toISOString() : d);
      const from = i.from && at(i.from), end = i.to && real(i.to) ? at(addDays(i.to, 1)) : undefined;
      if ((i.from && (!from || !real(i.from))) || (i.to && !end)) return { ok: false, invalid: "from and to must be real days, YYYY-MM-DD." };
      if (from) q = q.gte(col as "id", from);
      if (end) q = q.lt(col as "id", end);
    }
    if (i.search) {
      // quoted for PostgREST; % and _ are search signs in the database, so they are dropped
      const words = i.search.replace(/[%_\\"]/g, " ").trim();
      if (words.length < 2) return { ok: false, invalid: "Search needs at least two letters or digits." };
      q = q.or(k.search.map((c) => `${c}.ilike."%${words}%"`).join(","));
    }
    const { data, count, error } = await q.order(k.order[0] as "id", { ascending: k.order[1] }).order("id").range(start, start + MAX_ROWS - 1);
    // asking past the last row is an error for the database, not for the person
    if (error && error.code !== "PGRST103") { console.error("[admin assistant] list", i.kind, error.message); return FAILED; }
    const found = (data ?? []) as unknown as Record<string, unknown>[];
    const rows = found.map((r) => { const cells = k.cells(r); return { ref: cells[0], href: k.href(r), cells }; });
    const r = rowsText({ title: k.title, heads: k.heads, rows: rows.map((x) => x.cells), from: start, total: count ?? rows.length });
    return told(r.text, { type: "list", kind: i.kind, title: k.title, heads: k.heads, rows: rows.slice(0, r.shown), total: count ?? rows.length, next: r.next });
  },
});

/** a day that exists: the 31st of February does not */
const real = (d: string) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

const today = command<Record<string, never>, Told>({
  name: "assistant.today", cap: "team", rung: "read",
  label: { fr: "Ce qui attend aujourd'hui", en: "What is waiting today" },
  input: z.object({}),
  async run(ctx) {
    const d = await loadToday(ctx.sb, ctx.staff!.role, ctx.t ?? frT);
    const todo = d.groups.flatMap((g) => g.rows.map((r) => ({ ref: r.key, href: r.href, cells: [g.bucket, cell(r.who), cell(r.what, 110), cell(r.when, 40)] })));
    const agenda = d.agenda.map((a) => ({ ref: a.key, href: a.href, cells: ["agenda", cell(a.who), cell(a.noStreet, 110), cell(a.time, 40)] }));
    const rows = [...todo, ...agenda];
    const heads = ["when", "who", "what", "detail"];
    const r = rowsText({ title: "Today", heads, rows: rows.map((x) => x.cells), from: 0, total: rows.length });
    const text = r.next === null ? r.text : r.text.replace(/ more: ask again.*$/, " more on the page Aujourd'hui (/admin).");
    const notes = [d.over.length ? `Not listed here: ${d.over.map((o) => `${o.n} more of kind ${o.kind}`).join(", ")}.` : "", d.failed ? "Part of the list could not be read: say so." : ""];
    return told([text, ...notes].filter(Boolean).join("\n"), { type: "list", kind: "today", title: "Today", heads, rows: rows.slice(0, r.shown), total: rows.length, next: null });
  },
});

/** in a preview `to` is a client's number or e-mail, or a stage: only the first two are hidden (CON-342) */
const noContact = (key: string, v: unknown) => (key === "to" && typeof v === "string" ? scrubText(v) : v);

/**
 * `commands` is handed over by tools.ts, not imported: the registry pulls in every command, and
 * this file is read by tests that need none of them.
 */
export function coreTools(commandNamed: (name: string) => AnyCommand | undefined): AnyCommand[] {
  const NAME = z.string().max(80).describe("The command's tool name, as found by tool search.");
  const unknown = (n: string) => ({ ok: false as const, invalid: `No command called "${cell(n)}". Find it with tool search first.` });

  const preview = command<{ command: string; input: Record<string, unknown> }, Told>({
    name: "assistant.preview", cap: "team", rung: "read",
    label: { fr: "Voir ce qu'une action ferait", en: "See what an action would do" },
    input: z.object({ command: NAME, input: z.record(z.string(), z.unknown()).describe("The input that command's own schema asks for.") }),
    async run(ctx, i) {
      const c = commandNamed(i.command);
      if (!c) return unknown(i.command);
      if (!c.preview) return { ok: false, invalid: `${i.command} has no preview. Tell the person what it would change, in words.` };
      const o = await previewOf(c, i.input, ctx);
      if (!o.ok) return o as Outcome<Told>;
      return told(fit(`Preview only, nothing was done or sent.\n${JSON.stringify(o.value, noContact)}`, "The rest shows on the screen."));
    },
  });

  const explain = command<{ command: string }, Told>({
    name: "assistant.explain_refusal", cap: "team", rung: "read",
    label: { fr: "Expliquer un refus", en: "Explain a refusal" },
    input: z.object({ command: NAME }),
    async run(ctx, i) {
      const c = commandNamed(i.command);
      if (!c) return unknown(i.command);
      const me = ctx.staff!;
      const who = CAPS[c.cap].roles.map((r) => ROLE_LABEL[r]).join(", ");
      const g = gate(me, c.cap, ctx.aal);
      const why = g === "ok" ? "This person may do it."
        : g === "denied" ? `Their role, ${ROLE_LABEL[me.role]}, may not do it. The owner can change a role in Réglages › Équipe (/admin/settings/users).`
        : g === "mfa" ? "Their role may, but the two-step code is missing: /admin/mfa." : "Their role may, once two-step login is set up: /admin/mfa/setup.";
      return told(`${c.label.fr}. ${why} Open to: ${who}.${needsMfa(me.role, c.cap) ? " Needs the two-step code." : ""}`);
    },
  });

  return [find, get, list, today, history, preview, explain];
}

/** never shown to the model from the history: contact details, and columns that say nothing */
const PRIVATE = new Set(["phone", "phone_key", "email", "address", "customer_name", "buyer", "seller", "signature_path"]);
/** written by a client, so marked as their words here too */
const CLIENT_WORDS = new Set(["message", "text", "client_text", "note", "decline_reason", "description"]);
const NOISE = new Set(["id", "version", "updated_at", "updated_by", "created_at", "created_by"]);

function changes(before: unknown, after: unknown): string {
  const b = (before ?? {}) as Record<string, unknown>, a = (after ?? {}) as Record<string, unknown>;
  const say = (f: string, v: unknown) => {
    if (v === null || v === undefined) return "empty";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return CLIENT_WORDS.has(f) ? fromClient(s, 50) : cell(s, 50);
  };
  return Object.keys({ ...b, ...a }).filter((f) => !NOISE.has(f) && JSON.stringify(b[f]) !== JSON.stringify(a[f]))
    .map((f) => (PRIVATE.has(f) ? `${f} changed` : `${f}: ${say(f, b[f])} to ${say(f, a[f])}`)).slice(0, 6).join("; ");
}

/** what changed on a record and what it said before; doing the undo itself comes with CON-337 */
const history = command<{ kind: KindName; ref: string }, Told>({
  name: "assistant.undo_lookup", cap: "automations", rung: "read",
  label: { fr: "Retrouver ce qui a changé et l'ancienne valeur", en: "Find what changed and the old value" },
  input: z.object({ kind: z.enum(KINDS), ref: REF.describe("The ref column of find or list.") }),
  async run(ctx, { kind, ref }) {
    const no = closed(ctx, kind);
    if (no) return no;
    const { row, failed } = await one(ctx, kind, ref);
    if (failed) return FAILED;
    if (!row) return { ok: false, invalid: `No ${kind} with this ref. Use find or list to get the right one.` };
    const [{ data, error, count }, { data: team }] = await Promise.all([
      ctx.sb.from("activity").select("at, actor, via, action, before, after", { count: "exact" })
        .eq("table_name", RECORDS[kind].table).eq("row_id", String(row.id)).order("id", { ascending: false }).limit(10),
      ctx.sb.from("profiles").select("id, full_name"),
    ]);
    if (error) return FAILED;
    const names = new Map((team ?? []).map((p) => [p.id, p.full_name]));
    const heads = ["when", "who", "how", "what changed"];
    const rows = (data ?? []).map((h) => [formatDateTime(h.at), h.actor ? cell(names.get(h.actor) ?? "former member", 40) : "automatic", (VIAS as readonly string[]).includes(h.via) ? h.via : "screen",
      h.action === "update" ? changes(h.before, h.after) || "nothing visible" : h.action === "insert" ? "created" : "deleted"]);
    const r = rowsText({ title: "Changes, newest first", heads, rows, from: 0, total: count ?? rows.length });
    return told(r.next === null ? r.text : r.text.replace(/ more: ask again.*$/, " older ones in Réglages › Historique (/admin/settings/history)."));
  },
});
