// CON-161: Lighthouse accessibility on admin pages, at 1440×900 and 390×844, against a local build.
// Signs in as the local dev root once, then hands its cookies to Lighthouse as a header.
// Lighthouse is fetched by npx on first use (not a dependency of the site):
//   node scripts/db/dev-root.mjs && node scripts/e2e/lighthouse-admin.mjs http://localhost:3112
//   PAGES=settings,journal node scripts/e2e/lighthouse-admin.mjs …   (default: the CON-76 pages)
// Exits 1 when a page scores under MIN (95), and lists what Lighthouse flagged.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHROME, open } from "./browser.mjs";
import { devRoot, loginAs } from "./login.mjs";

const [base] = process.argv.slice(2);
if (!base || !/localhost|127\.0\.0\.1/.test(base)) throw new Error("usage: lighthouse-admin.mjs http://localhost:<port> (a local build only)");
const MIN = 95;
const LIGHTHOUSE = "lighthouse@12";
// "login" is the sign-in page, measured signed out; the rest are /admin/<page>, signed in
const pages = (process.env.PAGES ?? "settings,journal,notifications,login").split(",");
const sizes = [
  { name: "1440", args: ["--preset=desktop", "--screenEmulation.width=1440", "--screenEmulation.height=900"] },
  { name: "390", args: ["--form-factor=mobile", "--screenEmulation.mobile", "--screenEmulation.width=390", "--screenEmulation.height=844", "--screenEmulation.deviceScaleFactor=3"] },
];

// ---- sign in once, keep the session's cookies
const b = await open(1440, 900);
await loginAs(b, base, devRoot());
const { cookies } = await b.send("Network.getCookies", { urls: [base] });
// an error page also scores well: make sure each signed-in page really renders, with its heading
for (const page of pages.filter((p) => p !== "login")) {
  await b.go(`${base}/admin/${page}`);
  const h1 = await b.ev("document.querySelector('main h1, h1')?.textContent?.trim() ?? ''");
  // an order adds ?tab= to its own address
  if (!h1 || (await b.url()).split("?")[0] !== `/admin/${page.split("?")[0]}`) throw new Error(`/admin/${page} did not render (heading: "${h1}")`);
}
b.close();
const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
if (!cookies.length) throw new Error("sign-in left no cookies");

const dir = mkdtempSync(join(tmpdir(), "lh-"));
const headers = join(dir, "headers.json");
writeFileSync(headers, JSON.stringify({ Cookie: cookie }));

let failed = 0;
const rows = [];
for (const page of pages) {
  const signedIn = page !== "login";
  const url = `${base}/admin/${page}`;
  for (const size of sizes) {
    // a record page ("requests/D-2026-0001") has a slash: keep it out of the file name
    const out = join(dir, `${page.replace(/[/?=&:]/g, "_")}-${size.name}.json`);
    execFileSync("npx", ["--yes", LIGHTHOUSE, url, "--only-categories=accessibility", "--output=json", `--output-path=${out}`, "--quiet",
      "--chrome-flags=--headless=new", ...size.args, ...(signedIn ? [`--extra-headers=${headers}`] : [])],
    // npx is npx.cmd on Windows, which Node only starts through a shell
    { stdio: ["ignore", "ignore", "inherit"], shell: process.platform === "win32", env: { ...process.env, CHROME_PATH: CHROME, npm_config_loglevel: "error" } });
    const r = JSON.parse(readFileSync(out, "utf8"));
    const score = Math.round(r.categories.accessibility.score * 100);
    // a signed-in page that bounced to the sign-in form would measure the wrong page
    const landed = new URL(r.finalDisplayedUrl ?? r.finalUrl).pathname;
    // a split link (?fiche=, CON-185) goes to the record's own page on a phone: that is the page to measure there
    const fiche = new URLSearchParams(page.split("?")[1]).get("fiche");
    const wrong = landed !== `/admin/${page.split("?")[0]}` && !(fiche && landed.endsWith(`/${fiche}`));
    const flagged = Object.values(r.audits)
      .filter((a) => a.score !== null && a.score < 1 && a.scoreDisplayMode === "binary")
      .map((a) => `${a.id}: ${(a.details?.items ?? []).slice(0, 4).map((i) => i.node?.selector ?? i.node?.snippet ?? "").filter(Boolean).join(" | ")}`);
    if (score < MIN || wrong) failed++;
    rows.push(`${score < MIN || wrong ? "FAIL" : "PASS"} /admin/${page} ${size.name}px: ${score}${wrong ? ` (landed on ${landed})` : ""}`);
    for (const f of flagged) rows.push(`       ${f}`);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(rows.join("\n"));
console.log(failed ? `${failed} UNDER ${MIN}` : `ALL ${MIN}+`);
process.exit(failed ? 1 : 0);
