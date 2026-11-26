// Site analytics for the dashboard: PostHog (EU) read through its query API with a personal
// key, so the manager never opens PostHog. Off (null) until the keys are set in Vercel.
import { type Source, SOURCES } from "@/lib/analytics/events";
import { isDay } from "@/lib/dashboard/period";
import { IntegrationError } from "./types";

export type SiteStats = {
  visits: number;
  pageviews: number;
  configurator: number;
  designing: number;
  finished: number;
  requests: number;
  sources: { source: Source; visits: number }[];
  pages: { page: string; views: number }[];
};
export interface SiteAnalytics { stats(from: string, to: string): Promise<SiteStats> }

const TZ = "Africa/Casablanca";
const DESIGN = "('configurator_shape', 'configurator_finish', 'configurator_option', 'configurator_size')";

/** the period in Oujda's days; the dates are checked before they reach the query */
const within = (from: string, to: string) => {
  if (!isDay(from) || !isDay(to)) throw new IntegrationError("posthog", "bad period");
  return `toDate(toTimeZone(timestamp, '${TZ}')) >= toDate('${from}') AND toDate(toTimeZone(timestamp, '${TZ}')) <= toDate('${to}')`;
};

export function queries(from: string, to: string) {
  const w = within(from, to);
  const landing = "toString(properties.landing) = 'true'";
  return {
    totals: `SELECT
        countIf(event = '$pageview' AND ${landing}),
        countIf(event = '$pageview'),
        countIf(event = '$pageview' AND properties.page = '/configurateur'),
        count(DISTINCT if(event IN ${DESIGN}, distinct_id, NULL)),
        count(DISTINCT if(event IN ('configurator_export', 'configurator_quote_open'), distinct_id, NULL)),
        countIf(event = 'request_sent')
      FROM events WHERE ${w}`,
    sources: `SELECT toString(properties.source), count() FROM events
      WHERE event = '$pageview' AND ${landing} AND ${w} GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    pages: `SELECT toString(properties.page), count() FROM events
      WHERE event = '$pageview' AND ${w} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
  };
}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : Number(x) || 0);

export function posthogReader(o: { key: string; project: string; host?: string }, fetchImpl: typeof fetch = fetch): SiteAnalytics {
  const host = (o.host ?? "https://eu.posthog.com").replace(/\/$/, "");
  const run = async (query: string): Promise<unknown[][]> => {
    const r = await fetchImpl(`${host}/api/projects/${encodeURIComponent(o.project)}/query/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${o.key}`, "Content-Type": "application/json" },
      // a slow analytics service must not hold the dashboard
      signal: AbortSignal.timeout(8_000),
      body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
    });
    if (!r.ok) throw new IntegrationError("posthog", `${r.status} ${(await r.text()).slice(0, 200)}`);
    const j = (await r.json()) as { results?: unknown[][] };
    return Array.isArray(j.results) ? j.results : [];
  };
  return {
    async stats(from, to) {
      const q = queries(from, to);
      const [totals, sources, pages] = await Promise.all([run(q.totals), run(q.sources), run(q.pages)]);
      const t = totals[0] ?? [];
      return {
        visits: num(t[0]), pageviews: num(t[1]), configurator: num(t[2]), designing: num(t[3]), finished: num(t[4]), requests: num(t[5]),
        sources: sources
          .map(([s, n]) => ({ source: (SOURCES as string[]).includes(String(s)) ? (String(s) as Source) : "other", visits: num(n) }))
          // "other" may come back twice (an unknown tag folds into it): add them up
          .reduce<{ source: Source; visits: number }[]>((acc, x) => {
            const hit = acc.find((a) => a.source === x.source);
            if (hit) hit.visits += x.visits; else acc.push({ ...x });
            return acc;
          }, [])
          .sort((a, b) => b.visits - a.visits),
        // an event without a page has no name to show: it is left out, never counted as the home page
        pages: pages.filter(([p]) => typeof p === "string" && p && p !== "null").map(([p, n]) => ({ page: String(p), views: num(n) })),
      };
    },
  };
}

export function fakeAnalytics(s: SiteStats): SiteAnalytics & { asked: [string, string][] } {
  const asked: [string, string][] = [];
  return { asked, async stats(from, to) { asked.push([from, to]); return s; } };
}

/** the real reader when this deployment has the keys, otherwise null (the dashboard hides it) */
export function siteAnalytics(): SiteAnalytics | null {
  const key = process.env.POSTHOG_PERSONAL_KEY, project = process.env.POSTHOG_PROJECT_ID;
  return key && project && process.env.NEXT_PUBLIC_POSTHOG_KEY ? posthogReader({ key, project, host: process.env.POSTHOG_API_HOST }) : null;
}
