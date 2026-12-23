// npm run test:analytics: the site's own statistics, end to end (CON-241). They are off without a
// PostHog key, and the key is read at build time, so this makes a build with test keys that point at
// a stand-in on this machine, starts both, and runs analytics.mjs at the two sizes.
// Needs the local Supabase. It replaces .next: stop a server running from this folder first, and
// build again afterwards.
import { spawn, spawnSync } from "node:child_process";

// ports of their own, so another session's server can stay up: ANALYTICS_PORT, POSTHOG_PORT
const PORT = Number(process.env.ANALYTICS_PORT ?? 3187), PH = Number(process.env.POSTHOG_PORT ?? 3199);
const base = `http://localhost:${PORT}`, ph = `http://localhost:${PH}`;
const env = {
  ...process.env,
  NEXT_PUBLIC_SITE_URL: base,
  // made-up keys: nothing here can reach the real PostHog
  NEXT_PUBLIC_POSTHOG_KEY: "phc_e2e", NEXT_PUBLIC_POSTHOG_HOST: ph,
  POSTHOG_API_HOST: ph, POSTHOG_PERSONAL_KEY: "phx_e2e", POSTHOG_PROJECT_ID: "1",
};
const node = (...args) => spawnSync(process.execPath, args, { stdio: "inherit", env }).status ?? 1;
const must = (what, code) => { if (code) { console.error(`${what} failed`); process.exit(1); } };
const NEXT = "node_modules/next/dist/bin/next";

must("seeding the test team", node("scripts/db/seed-users.mjs"));
must("build", node(NEXT, "build"));
const up = [spawn(process.execPath, ["scripts/e2e/posthog-fake.mjs", String(PH)], { stdio: "inherit" }), spawn(process.execPath, [NEXT, "start", "-p", String(PORT)], { stdio: "inherit", env })];
process.on("exit", () => up.forEach((p) => p.kill()));
const answers = async (url) => {
  for (let i = 0; i < 60; i++) { if (await fetch(url).then((r) => r.ok, () => false)) return 0; await new Promise((r) => setTimeout(r, 1000)); }
  return 1;
};
must("the PostHog stand-in", await answers(`${ph}/events`));
must("the site", await answers(`${base}/fr`));

// both sizes run even when the first one fails
const bad = [["1440", "900"], ["390", "844"]].map((size) => node("scripts/e2e/analytics.mjs", base, ...size, ph)).filter(Boolean).length;
process.exit(bad ? 1 : 0);
