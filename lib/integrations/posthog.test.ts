import { describe, expect, test } from "vitest";
import { posthogReader, queries, siteAnalytics } from "./posthog";

const reply = (results: unknown[][]) => new Response(JSON.stringify({ results }), { status: 200 });

describe("PostHog reader", () => {
  test("asks three queries for the period in Oujda's days, and reads the answers", async () => {
    const seen: { url: string; auth: string; query: string }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      const q = JSON.parse(String(init.body)).query.query as string;
      seen.push({ url, auth: (init.headers as Record<string, string>).Authorization, query: q });
      if (q.includes("SELECT toString(properties.source)")) return reply([["google", 40], ["direct", 25], ["other", 3], ["mystery", 2]]);
      if (q.includes("SELECT toString(properties.page)")) return reply([["/", 120], ["/configurateur", 60], [null, 1]]);
      return reply([[70, 210, 60, 35, 12, 9]]);
    }) as unknown as typeof fetch;
    const s = await posthogReader({ key: "phx_k", project: "123" }, fake).stats("2026-11-01", "2026-11-19");
    expect(s).toEqual({
      visits: 70, pageviews: 210, configurator: 60, designing: 35, finished: 12, requests: 9,
      sources: [{ source: "google", visits: 40 }, { source: "direct", visits: 25 }, { source: "other", visits: 5 }],
      pages: [{ page: "/", views: 120 }, { page: "/configurateur", views: 60 }],
    });
    expect(seen).toHaveLength(3);
    expect(seen[0].url).toBe("https://eu.posthog.com/api/projects/123/query/");
    expect(seen[0].auth).toBe("Bearer phx_k");
    expect(seen[0].query).toContain("toDate('2026-11-01')");
    expect(seen[0].query).toContain("Africa/Casablanca");
  });
  test("a refusal is an integration error; a bad date never reaches the query", async () => {
    const no = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch;
    await expect(posthogReader({ key: "k", project: "1" }, no).stats("2026-11-01", "2026-11-02")).rejects.toThrow(/posthog: 401/);
    expect(() => queries("2026-11-01'); DROP", "2026-11-02")).toThrow(/bad period/);
  });
  test("off until the three keys are set", () => {
    expect(siteAnalytics()).toBeNull();
  });
});
