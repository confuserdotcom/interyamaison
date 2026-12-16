import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { buildSuppliers, groupSuppliers, legacySuppliersQuery, type PurchaseRow, selectSuppliers, type SupplierRow, suppliersView } from "./suppliersView";

const sup = (id: string, p: Partial<SupplierRow> = {}): SupplierRow => ({ id, version: 1, name: id, phone: null, email: null, lead_days: null, note: null, active: true, ...p });
const po = (id: string, supplier_id: string, day: string, p: Partial<PurchaseRow> = {}): PurchaseRow =>
  ({ id, supplier_id, status: "sent", sent_at: `${day}T10:00:00Z`, created_at: "2026-01-01T10:00:00Z", ...p });

const all = buildSuppliers(
  [sup("Miroiterie", { phone: "0536 68 12 34" }), sup("Atlas Alu"), sup("Électro LED"), sup("Vieux fournisseur", { active: false })],
  [{ kind: "glass", supplier_id: "Miroiterie" }, { kind: "glass", supplier_id: "Miroiterie" }, { kind: "frame", supplier_id: "Atlas Alu" }, { kind: "other", supplier_id: null }],
  [
    po("p1", "Miroiterie", "2026-10-01"),
    po("p2", "Miroiterie", "2026-11-01"),
    po("p3", "Atlas Alu", "2026-09-01", { status: "received" }),
    po("p4", "Atlas Alu", "2026-12-01", { status: "draft", sent_at: null }),
    po("p5", "Électro LED", "2026-12-02", { status: "cancelled" }),
    po("p6", "Vieux fournisseur", "2026-03-01", { status: "cancelled" }),
  ],
  [
    { purchase_id: "p2", kind: "led", received_qty: 0 },
    { purchase_id: "p4", kind: "driver", received_qty: 0 },
    { purchase_id: "p5", kind: "led", received_qty: 0 },
    { purchase_id: "p6", kind: "fixing", received_qty: 4 },
    { purchase_id: "p6", kind: "glass", received_qty: 0 },
  ],
);
const of = (id: string) => all.find((s) => s.id === id)!;
const q = (s: string) => parseView(suppliersView, new URLSearchParams(s));
const names = (s: string) => selectSuppliers(all, q(s)).map((x) => x.name);

describe("what a supplier supplies", () => {
  it("is the kinds of their materials and of what was bought from them", () => {
    expect(of("Miroiterie")).toMatchObject({ supplies: ["glass", "led"], materials: 2 });
  });
  it("leaves out drafts, and a cancelled order nothing came from", () => {
    expect(of("Atlas Alu").supplies).toEqual(["frame"]);
    expect(of("Électro LED")).toMatchObject({ supplies: [], last: null });
    expect(of("Vieux fournisseur")).toMatchObject({ supplies: ["fixing"], last: "2026-03-01T10:00:00Z" });
  });
  it("dates the last purchase from the newest order sent", () => {
    expect(of("Miroiterie").last).toBe("2026-11-01T10:00:00Z");
    expect(of("Atlas Alu").last).toBe("2026-09-01T10:00:00Z");
  });
});

describe("the suppliers list", () => {
  it("filters by what they supply, either kind, and by state", () => {
    expect(names("f=supplies:glass")).toEqual(["Miroiterie"]);
    expect(names("f=supplies:frame,supplies:led")).toEqual(["Atlas Alu", "Miroiterie"]);
    expect(names("f=state:inactive")).toEqual(["Vieux fournisseur"]);
  });
  it("searches the name and the phone", () => {
    expect(names("q=electro")).toEqual(["Électro LED"]);
    expect(names("q=053668")).toEqual(["Miroiterie"]);
  });
  it("sorts by name, and by last purchase with the never-bought-from last both ways", () => {
    expect(names("")).toEqual(["Atlas Alu", "Électro LED", "Miroiterie", "Vieux fournisseur"]);
    expect(names("sort=-last")).toEqual(["Miroiterie", "Atlas Alu", "Vieux fournisseur", "Électro LED"]);
    expect(names("sort=last")).toEqual(["Vieux fournisseur", "Atlas Alu", "Miroiterie", "Électro LED"]);
  });
  it("puts active ones first, each section with its rows, empty ones left out", () => {
    expect(groupSuppliers(selectSuppliers(all, q("")), "state").map((s) => [s.key, s.rows.length])).toEqual([["active", 3], ["inactive", 1]]);
    expect(groupSuppliers(selectSuppliers(all, q("f=supplies:glass")), "state")).toHaveLength(1);
    expect(groupSuppliers(all, null)).toHaveLength(1);
  });
});

describe("old suppliers links", () => {
  it("keep their tab; the old plain second page was the active ones", () => {
    expect(legacySuppliersQuery({ tab: "inactive" })).toBe("f=state%3Ainactive");
    expect(legacySuppliersQuery({ tab: "active", q: "alu" })).toBe("q=alu&f=state%3Aactive");
    expect(legacySuppliersQuery({ after: "abc" })).toBe("f=state%3Aactive");
    expect(legacySuppliersQuery({ q: "alu" })).toBeNull();
  });
});
