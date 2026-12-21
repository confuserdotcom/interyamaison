// The redesign proof's click-through numbers (CON-376, docs/quality/redesign-proof.md), for one
// period of Oujda days, from PostHog. A visit is one PostHog id: the site keeps it for one page
// load and the in-site page changes after it (lib/analytics/send.ts), with no cookie.
//
//   node scripts/quality/proof-numbers.mjs 2026-12-07 2026-12-20 --print
//       prints the query, to paste in PostHog (SQL editor): no key leaves PostHog
//   POSTHOG_PERSONAL_KEY=… POSTHOG_PROJECT_ID=… node scripts/quality/proof-numbers.mjs 2026-12-07 2026-12-20
//       runs it and prints the five numbers (the same read-only key the dashboard uses)
//
// Only production visits count (env = 'production', set on every event since CON-62).
const [from, to, flag] = process.argv.slice(2);
const day = /^\d{4}-\d{2}-\d{2}$/;
if (!day.test(from ?? "") || !day.test(to ?? "")) {
  console.error("usage: node scripts/quality/proof-numbers.mjs <from yyyy-mm-dd> <to yyyy-mm-dd> [--print]");
  process.exit(2);
}

const TZ = "Africa/Casablanca";
const page = "toString(properties.page)";
const query = `SELECT
    count() AS visits,
    countIf(catalogue = 1) AS saw_catalogue,
    countIf(catalogue = 1 AND product = 1) AS catalogue_then_product,
    countIf(product = 1) AS saw_product,
    countIf(product = 1 AND ordered = 1) AS product_then_order,
    countIf(whatsapp = 1) AS whatsapp,
    countIf(views = 1) AS one_page
  FROM (
    SELECT distinct_id,
      countIf(event = '$pageview') AS views,
      max(if(event = '$pageview' AND startsWith(${page}, '/catalogue'), 1, 0)) AS catalogue,
      max(if(event = '$pageview' AND startsWith(${page}, '/produit/'), 1, 0)) AS product,
      max(if(event IN ('buy_now', 'add_to_cart'), 1, 0)) AS ordered,
      max(if(event = 'whatsapp_click', 1, 0)) AS whatsapp
    FROM events
    WHERE toDate(toTimeZone(timestamp, '${TZ}')) >= toDate('${from}')
      AND toDate(toTimeZone(timestamp, '${TZ}')) <= toDate('${to}')
      AND toString(properties.env) = 'production'
    GROUP BY distinct_id
    HAVING views > 0
  )`;

if (flag === "--print") {
  console.log(query);
  process.exit(0);
}

const key = process.env.POSTHOG_PERSONAL_KEY, project = process.env.POSTHOG_PROJECT_ID;
if (!key || !project) {
  console.error("POSTHOG_PERSONAL_KEY and POSTHOG_PROJECT_ID are not set: use --print and paste the query in PostHog");
  process.exit(2);
}
const host = (process.env.POSTHOG_API_HOST ?? "https://eu.posthog.com").replace(/\/$/, "");
const r = await fetch(`${host}/api/projects/${encodeURIComponent(project)}/query/`, {
  method: "POST",
  headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
});
if (!r.ok) { console.error(`PostHog answered ${r.status}: ${(await r.text()).slice(0, 300)}`); process.exit(1); }
const row = ((await r.json()).results?.[0] ?? []).map(Number);
if (row.length !== 7 || row.some((n) => !Number.isFinite(n))) { console.error(`unexpected answer from PostHog: ${JSON.stringify(row)}`); process.exit(1); }
const [visits, cat, catProd, prod, prodOrder, wa, one] = row;
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)} %` : "n/a (none)");
console.log(`${from} to ${to}, production visits: ${visits}`);
console.log(`catalogue → product   ${pct(catProd, cat)}  (${catProd} of ${cat} visits that saw the catalogue)`);
console.log(`product → order now   ${pct(prodOrder, prod)}  (${prodOrder} of ${prod} visits that saw a product)`);
console.log(`WhatsApp taps         ${pct(wa, visits)}  (${wa} visits)`);
console.log(`left after one page   ${pct(one, visits)}  (${one} visits)`);
