import { describe, expect, it } from "vitest";
import { CAPS, ROLES, can, capsFor, needsMfa, roleCapsSql } from "./matrix";

// the D5 matrix, cell by cell: who may do what
const EXPECT: Record<string, string[]> = {
  team: ["owner", "manager", "staff", "artisan", "accountant"],
  "sales.read": ["owner", "manager", "staff", "accountant"],
  "sales.write": ["owner", "manager", "staff"],
  "pricing.override": ["owner", "manager"],
  "payments.write": ["owner", "manager", "staff"],
  "invoices.read": ["owner", "manager", "accountant"],
  "invoices.write": ["owner", "manager"],
  "production.work": ["owner", "manager", "staff", "artisan"],
  "production.assign": ["owner", "manager"],
  "stock.read": ["owner", "manager", "staff", "artisan", "accountant"],
  "stock.move": ["owner", "manager", "staff", "artisan"],
  "purchasing.read": ["owner", "manager", "accountant"],
  "purchasing.write": ["owner", "manager"],
  "deliveries.read": ["owner", "manager", "staff", "artisan"],
  "deliveries.write": ["owner", "manager", "staff"],
  "catalogue.write": ["owner", "manager"],
  "reports.read": ["owner", "manager", "accountant"],
  import: ["owner", "manager"],
  export: ["owner", "accountant"],
  "practice.wipe": ["owner"],
  automations: ["owner", "manager"],
  "users.manage": ["owner"],
  "company.manage": ["owner"],
};

describe("permission matrix", () => {
  it("has the five roles", () => {
    expect([...ROLES]).toEqual(["owner", "manager", "staff", "artisan", "accountant"]);
  });

  it("lists exactly the expected capabilities", () => {
    expect(Object.keys(CAPS).sort()).toEqual(Object.keys(EXPECT).sort());
  });

  for (const [cap, who] of Object.entries(EXPECT)) {
    it(`${cap}: ${who.join(", ")}`, () => {
      for (const r of ROLES) expect(can(r, cap as keyof typeof CAPS), `${r} ${cap}`).toBe(who.includes(r));
    });
  }

  it("refuses a missing role and an unknown capability", () => {
    expect(can(null, "team")).toBe(false);
    expect(can("owner", "nope" as never)).toBe(false);
  });

  it("the accountant writes nothing", () => {
    const writes = capsFor("accountant").filter((c) => !/\.read$/.test(c) && c !== "team" && c !== "export");
    expect(writes).toEqual([]);
  });

  it("the artisan never sees money", () => {
    for (const c of ["sales.read", "invoices.read", "reports.read", "purchasing.read", "payments.write"] as const) expect(can("artisan", c)).toBe(false);
  });

  it("owner, manager and accountant need the two-step login for everything", () => {
    for (const r of ["owner", "manager", "accountant"] as const) for (const c of capsFor(r)) expect(needsMfa(r, c), `${r} ${c}`).toBe(true);
  });

  it("staff and artisan work without it", () => {
    for (const r of ["staff", "artisan"] as const) for (const c of capsFor(r)) expect(needsMfa(r, c), `${r} ${c}`).toBe(false);
  });

  it("money, invoices, users and import are flagged two-step on their own", () => {
    for (const c of ["pricing.override", "invoices.write", "reports.read", "import", "export", "practice.wipe", "users.manage", "company.manage"] as const) expect(CAPS[c].mfa).toBe(true);
    expect(CAPS["payments.write"].mfa).toBe(false);
  });

  it("writes one SQL row per allowed pair, sorted, with the mfa flag", () => {
    const sql = roleCapsSql();
    const rows = sql.match(/\('[a-z]+', '[a-z.]+', (true|false)\)/g) ?? [];
    const pairs = Object.values(EXPECT).reduce((n, w) => n + w.length, 0);
    expect(rows.length).toBe(pairs);
    expect(sql).toContain("('artisan', 'production.work', false)");
    expect(sql).toContain("('accountant', 'reports.read', true)");
    expect(sql).not.toContain("('artisan', 'sales.read'");
    expect(roleCapsSql()).toBe(sql);
  });
});
