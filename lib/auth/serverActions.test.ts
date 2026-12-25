// Every server action is a public HTTP endpoint: anyone can call it with any arguments, whatever
// the page shows (CON-98). This test reads every "use server" file under app/ and checks that each
// exported function goes through a gate, `requireCan`, `requireSignedIn` or `requirePasswordChange` (lib/auth/session.ts),
// in its first statement, directly or through a helper in the same file. Admin route handlers
// (app/admin/**/route.ts: PDFs, CSV exports) are checked the same way.
//
// Actions that must be open (the shop, the client's tracking link, login) are listed in OPEN with the
// reason they are safe. A new action that is neither gated nor listed fails here, so it cannot ship
// unguarded by accident. The database's row-level security is the second wall; this is the first.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");
const GATES = new Set(["requireCan", "requireSignedIn", "requirePasswordChange"]);

/** open on purpose: file -> action -> what protects it instead */
const OPEN: Record<string, Record<string, string>> = {
  "app/[lang]/commande/actions.ts": {
    placeOrder: "public checkout: zod input, honeypot, every price recomputed on the server (priceLine), 5 orders per address and 300 overall per hour (order_rate)",
    saveAbandoned: "public: stores a lead only, 10 leads per address and 2000 overall per hour (lead_rate), silently skipped when limited",
  },
  "app/[lang]/commande/[ref]/actions.ts": {
    startCardPay: "the client's Pay button: the order reference is the key (10 random characters), 60 order pages and presses per address per hour (orderPageAllowed), writes nothing, returns the CMI form for what is owed now (CON-213)",
  },
  "app/[lang]/commande/[ref]/receiptActions.ts": {
    startReceipt: "the client's receipt, step 1: one upload link to a random path in a private bucket, 10 per address per hour, reads and writes nothing else (CON-298)",
    finishReceipt: "the client's receipt, step 2: the order reference is the key; the file's bytes are checked and add_shop_receipt refuses a cancelled, paid or card order and a second one waiting; never writes a payment (CON-298)",
  },
  "app/[lang]/commande/retrouver/actions.ts": {
    findOrder: "a client who lost the link: order number and phone must both match, counted with the order pages, 60 per address per hour, one answer for either mistake (CON-297)",
  },
  "app/payer/[token]/actions.ts": {
    startLinkPay: "the client's Pay button on a payment link: the unguessable token is the key (64 hex), read again through payment_link_view, writes nothing, returns the CMI form only while the link is open (CON-229)",
  },
  "app/[lang]/leads.ts": { sendLead: "public contact form: zod input, honeypot, 10 leads per address and 2000 overall per hour (lead_rate)" },
  "app/actions/design.ts": {
    saveDesign: "public studio save: zod input, no price stored, 30 per address and 2000 overall per hour (save_design)",
    updateDesign: "public: needs the design's secret edit token",
  },
  "app/actions/request.ts": {
    sendRequest: "public quote request form: zod input, honeypot, 5 per address per hour (submit_request)",
    prepareUploads: "public: signed upload links into the requests bucket only, size and type checked, 10 per address per hour",
  },
  "app/suivi/[token]/actions.ts": {
    acceptOnLink: "client tracking link: the unguessable token is the key, checked in the database",
    payOnLink: "client tracking link: token checked in the database",
    reviewOnLink: "client tracking link: token checked in the database",
    galleryOnLink: "client tracking link: token checked in the database",
  },
  "app/admin/login/actions.ts": { signIn: "the login itself" },
  "app/admin/forgot/actions.ts": { sendReset: "password reset request: says the same thing whether the address exists or not" },
  "app/admin/(app)/signout/actions.ts": { signOut: "signing out needs no right" },
  "app/admin/auth/confirm/actions.ts": { openLink: "the button behind an invitation or new-password link, which opens a session: Supabase checks its one-time token" },
  "app/admin/auth/reset/actions.ts": { openReset: "opens the session a reset link carries: Supabase checks its signature and dates, and it gives nothing its holder did not already have" },
};

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

type Fn = { exported: boolean; body: ts.ConciseBody };

function functionsOf(sf: ts.SourceFile): Map<string, Fn> {
  const out = new Map<string, Fn>();
  const exported = (s: ts.Statement) => !!ts.getModifiers(s as ts.HasModifiers)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && s.name && s.body) out.set(s.name.text, { exported: exported(s), body: s.body });
    if (ts.isVariableStatement(s))
      for (const d of s.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)))
          out.set(d.name.text, { exported: exported(s), body: d.initializer.body });
  }
  return out;
}

function calls(node: ts.Node): Set<string> {
  const out = new Set<string>();
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) out.add(n.expression.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return out;
}

/** for each exported action: "first" (gate in the first statement), "later", or "none" */
function scan() {
  const found: { file: string; name: string; gate: "first" | "later" | "none" }[] = [];
  for (const path of files(join(ROOT, "app"))) {
    const src = readFileSync(path, "utf8");
    const sf = ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true);
    const head = sf.statements[0];
    const isActions = !!head && ts.isExpressionStatement(head) && ts.isStringLiteral(head.expression) && head.expression.text === "use server";
    // Keys are always forward slashes, whatever the platform separator is (Windows checkouts use \).
    const rel = relative(ROOT, path).replace(/\\/g, "/");
    // admin route handlers (PDFs, exports) are endpoints too and follow the same rule
    const isAdminRoute = /^app\/admin\/.*\/route\.ts$/.test(rel);
    if (!isActions && !isAdminRoute) continue;
    const fns = functionsOf(sf);
    // a local helper that gates counts as a gate (e.g. `const x = await load(id)` where load calls requireCan)
    const gating = new Set<string>();
    for (let grew = true; grew; ) {
      grew = false;
      for (const [name, f] of fns)
        if (!gating.has(name) && [...calls(f.body)].some((c) => GATES.has(c) || gating.has(c))) { gating.add(name); grew = true; }
    }
    const isGate = (n: ts.Node) => [...calls(n)].some((c) => GATES.has(c) || gating.has(c));
    for (const [name, f] of fns) {
      if (!f.exported) continue;
      const first = ts.isBlock(f.body) ? f.body.statements[0] : f.body;
      const gate = first && isGate(first) ? "first" : gating.has(name) ? "later" : "none";
      found.push({ file: rel, name, gate });
    }
  }
  return found;
}

describe("server actions", () => {
  const actions = scan();

  it("finds the actions (the scan itself works)", () => {
    expect(actions.length).toBeGreaterThan(80);
    expect(actions).toContainEqual({ file: "app/admin/(app)/boutique/prix/actions.ts", name: "previewPrices", gate: "first" });
    expect(actions).toContainEqual({ file: "app/admin/(app)/invoices/export/route.ts", name: "GET", gate: "first" });
  });

  it("every action is gated in its first statement, or listed as open with a reason", () => {
    const wrong = actions
      .filter((a) => a.gate !== "first" && !OPEN[a.file]?.[a.name])
      .map((a) => `${a.file} ${a.name}: gate ${a.gate === "later" ? "not in the first statement" : "missing"}`);
    expect(wrong).toEqual([]);
  });

  it("the open list holds no action that no longer exists or is now gated", () => {
    const stale = Object.entries(OPEN).flatMap(([file, names]) =>
      Object.keys(names)
        .filter((name) => { const a = actions.find((x) => x.file === file && x.name === name); return !a || a.gate === "first"; })
        .map((name) => `${file} ${name}`),
    );
    expect(stale).toEqual([]);
  });

  it("no admin action is open, except signing in, out and the password reset", () => {
    const openAdmin = Object.entries(OPEN).flatMap(([file, names]) => (file.startsWith("app/admin/") ? Object.keys(names) : []));
    expect(openAdmin.sort()).toEqual(["openLink", "openReset", "sendReset", "signIn", "signOut"]);
  });
});
