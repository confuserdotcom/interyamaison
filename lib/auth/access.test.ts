import { expect, test } from "vitest";
import { gate, safeNext } from "./access";

test("gate", () => {
  expect(gate(null, "staff")).toBe("login");
  expect(gate({ role: "staff" }, "staff")).toBe("ok");
  expect(gate({ role: "staff" }, "manager", { current: "aal1", next: "aal1" })).toBe("denied");
  expect(gate({ role: "manager" }, "manager", { current: "aal2", next: "aal2" })).toBe("ok");
  expect(gate({ role: "manager" }, "manager", { current: "aal1", next: "aal2" })).toBe("mfa");
  expect(gate({ role: "manager" }, "manager", { current: "aal1", next: "aal1" })).toBe("mfa-setup");
  expect(gate({ role: "manager" }, "manager")).toBe("mfa-setup");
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
