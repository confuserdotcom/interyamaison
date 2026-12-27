// Local production build. Check even denied and missing private links.
import assert from "node:assert/strict";
const base = process.argv[2] || "http://localhost:3112";
for (const path of ["/fr", "/en/catalogue", "/admin/login", "/payer/example", "/suivi/example", "/fr/commande/example", "/en/design/example"]) {
  const { headers, status } = await fetch(new URL(path, base), { method: "HEAD", redirect: "manual" });
  assert.ok(status < 500, path);
  const isPublic = path === "/fr" || path === "/en/catalogue";
  if (isPublic) assert.equal(status, 200);
  const policy = headers.get("content-security-policy")?.split(/;\s*/);
  for (const rule of ["base-uri 'none'", "object-src 'none'", "frame-ancestors " + (isPublic ? "'self'" : "'none'")]) {
    assert.ok(policy?.includes(rule), path + " missing " + rule);
  }
  assert.equal(headers.has("x-powered-by"), false);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  if (!isPublic) {
    assert.match(headers.get("cache-control") || "", /no-store/);
    assert.equal(headers.get("referrer-policy"), /^\/(payer|suivi)\//.test(path) ? "no-referrer" : "same-origin");
    assert.match(headers.get("x-robots-tag") || "", /noindex/);
  }
  console.log("PASS", path);
}
