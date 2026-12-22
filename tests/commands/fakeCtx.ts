import type { Ctx } from "@/lib/admin/commands/types";
import type { Role } from "@/lib/admin/permissions/matrix";

/** what one awaited query answers, in the order the command awaits them */
export type Answer = { data?: unknown; error?: { message: string; code?: string; details?: string } | null };

/**
 * A command context with no database: each `sb.from(...)` or `sb.rpc(...)` chain records its calls and, when awaited,
 * answers the next item of `answers`. Enough to test a command's branches; RLS and SQL are tested
 * against a real database by `npm run test:db`.
 */
export function fakeCtx(opts: { role?: Role | null; aal2?: boolean; answers?: Answer[] } = {}) {
  const queries: { table: string; calls: [string, unknown[]][] }[] = [];
  const refreshed: string[] = [];
  /** work a command left for after its answer; a test runs it with `await f.later()` */
  const deferred: (() => unknown)[] = [];
  const answers = [...(opts.answers ?? [])];
  const from = (table: string) => {
    const q = { table, calls: [] as [string, unknown[]][] };
    queries.push(q);
    const chain: object = new Proxy({}, {
      get(_, prop) {
        if (prop === "then") {
          const a = answers.shift() ?? {};
          return (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve({ data: a.data ?? null, error: a.error ?? null }).then(ok, ko);
        }
        return (...args: unknown[]) => { q.calls.push([String(prop), args]); return chain; };
      },
    });
    return chain;
  };
  /** a database function: recorded as the query `rpc:<name>`, answered like any other */
  const rpc = (fn: string, args: unknown) => {
    const chain = from(`rpc:${fn}`) as Record<string, unknown>;
    queries[queries.length - 1].calls.push(["rpc", [args]]);
    return chain;
  };
  /** Storage: `storage.from(bucket).remove(paths)` is recorded as `storage:<bucket>` and answered in turn */
  const storage = { from: (bucket: string) => from(`storage:${bucket}`) };
  const role = opts.role === undefined ? "owner" : opts.role;
  const ctx: Ctx = {
    staff: role ? { id: "00000000-0000-4000-8000-000000000001", role } : null,
    aal: opts.aal2 === false ? { current: "aal1", next: "aal2" } : { current: "aal2", next: "aal2" },
    sb: { from, rpc, storage } as unknown as Ctx["sb"],
    refresh: { tag: (n) => refreshed.push(`tag:${n}`), path: (p, type) => refreshed.push(type ? `path:${p}:${type}` : `path:${p}`) },
    after: (work) => { deferred.push(work); },
  };
  const later = async () => { for (const w of deferred.splice(0)) await w(); };
  return { ctx, queries, refreshed, deferred, later, unanswered: () => answers.length };
}

/** the methods called on one recorded query, in order */
export const methods = (q: { calls: [string, unknown[]][] }) => q.calls.map(([m]) => m);
