import { expect, test } from "vitest";
import { gate, safeNext } from "./access";

const aal1 = { current: "aal1", next: "aal1" }, enrolled = { current: "aal1", next: "aal2" }, aal2 = { current: "aal2", next: "aal2" };

test("nobody signed in goes to login", () => {
  expect(gate(null, "team")).toBe("login");
});

test("a role without the capability is refused, whatever its login level", () => {
  expect(gate({ role: "staff" }, "users.manage", aal2)).toBe("denied");
  expect(gate({ role: "artisan" }, "sales.read", aal2)).toBe("denied");
  expect(gate({ role: "accountant" }, "sales.write", aal2)).toBe("denied");
  expect(gate({ role: "manager" }, "users.manage", aal2)).toBe("denied");
});

test("staff and artisan pass without the second step", () => {
  expect(gate({ role: "staff" }, "sales.write", aal1)).toBe("ok");
  expect(gate({ role: "artisan" }, "production.work")).toBe("ok");
});

test("owner, manager and accountant finish the second step first", () => {
  for (const role of ["owner", "manager", "accountant"] as const) {
    expect(gate({ role }, "team", aal2)).toBe("ok");
    expect(gate({ role }, "team", enrolled)).toBe("mfa");
    expect(gate({ role }, "team", aal1)).toBe("mfa-setup");
    expect(gate({ role }, "team")).toBe("mfa-setup");
  }
});

test("safeNext only allows admin paths on this site", () => {
  expect(safeNext("/admin/password")).toBe("/admin/password");
  expect(safeNext(null)).toBe("/admin");
  expect(safeNext("https://evil.example/admin")).toBe("/admin");
  expect(safeNext("//evil.example/admin")).toBe("/admin");
  expect(safeNext("/admin/../fr")).toBe("/admin");
  expect(safeNext("/admin\\evil")).toBe("/admin");
  expect(safeNext("/fr")).toBe("/admin");
});
