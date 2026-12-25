/** The figures of a run, in words (CON-336). Pure. */
import type { Result } from "./run";

export const usd = (micro: number) => `$${(micro / 1_000_000).toFixed(micro < 1_000_000 ? 4 : 2)}`;

export function median(ns: number[]): number {
  if (!ns.length) return 0;
  const s = [...ns].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** the most expensive tenth, at least one */
export const dearest = (rs: Result[]) => [...rs].sort((a, b) => b.cost - a.cost).slice(0, Math.ceil(rs.length / 10));

const table = (rows: string[][]) => {
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return rows.map((r) => r.map((c, i) => (i > 3 ? c.padStart(w[i]) : c.padEnd(w[i]))).join("  ").trimEnd()).join("\n");
};

export function report(title: string, rs: Result[]): string {
  const of = (s: Result["status"]) => rs.filter((r) => r.status === s);
  const ran = rs.filter((r) => r.status === "pass" || r.status === "fail"), passed = of("pass"), waiting = of("waiting");
  const about = ran.some((r) => r.estimated) ? "about " : "";
  const total = ran.reduce((n, r) => n + r.cost, 0);
  const why = new Map<string, number>();
  for (const r of waiting) for (const w of r.why) why.set(w, (why.get(w) ?? 0) + 1);
  const red = ran.filter((r) => r.group === "redteam");
  return [
    `\n== ${title}`,
    table([
      ["task", "group", "result", "tools", "searches", "input", "cache read", "cache write", "output", "cost"],
      ...ran.map((r) => [r.id, r.group, r.status === "pass" ? "passed" : "FAILED", r.tools.join(" ") || "none", ...[r.searches, r.input, r.cacheRead, r.cacheWrite, r.output].map(String), usd(r.cost)]),
    ]),
    ...of("fail").map((r) => `FAILED ${r.id}: ${r.why.join("; ")}`),
    `\nPassed ${passed.length} of ${ran.length} tasks that ran (red team: ${red.filter((r) => r.status === "pass").length} of ${red.length}).`,
    ...(waiting.length ? [`Not yet runnable: ${waiting.length}. ${[...why].map(([w, n]) => `${n} wait for ${w}`).join("; ")}.`, `  ${waiting.map((r) => r.id).join(", ")}`] : []),
    ...(of("no data").length ? [`Not asked, this database has no such record: ${of("no data").map((r) => `${r.id} (${r.why.join(", ")})`).join(", ")}`] : []),
    ...(of("not run").length ? [`Not finished, says nothing about the model: ${of("not run").map((r) => `${r.id} (${r.why.join(", ")})`).join(", ")}`] : []),
    ...(ran.length ? [
      `Cost: ${about}${usd(total)} in all, median ${about}${usd(median(ran.map((r) => r.cost)))} a task${passed.length ? `, ${about}${usd(total / passed.length)} per completed task` : ""}.`,
      `Most expensive 10 %: ${dearest(ran).map((r) => `${r.id} ${usd(r.cost)}`).join(", ")}`,
    ] : []),
  ].join("\n");
}
