import { expect, test } from "vitest";
import { bulkPlan } from "./bulk";

const today = "2026-12-10";

test("a day and a slot give a van delivery for every free mirror", () => {
  expect(bulkPlan({ planned_on: "2026-12-12", slot: "morning" }, today)).toEqual({
    p: {
      mode: "van", planned_on: "2026-12-12", slot: "morning", address: null, city: null, driver_id: null,
      install: false, courier: null, tracking: null, tracking_url: null, fee_c: 0, cod_c: 0, note: null, items: [],
    },
  });
});

test("the slot may stay open", () => {
  const r = bulkPlan({ planned_on: "2026-12-12", slot: "" }, today);
  expect("p" in r && r.p.slot).toBe(null);
});

test("a day is needed: planning several without one says nothing", () => {
  expect(bulkPlan({ planned_on: "", slot: "morning" }, today)).toEqual({ error: "Choisissez le jour de la livraison." });
});

test("a day that does not exist, or one gone by, is refused", () => {
  expect(bulkPlan({ planned_on: "2026-02-30", slot: "" }, today)).toEqual({ error: "La date n'est pas valable." });
  expect(bulkPlan({ planned_on: "2026-12-09", slot: "" }, today)).toEqual({ error: "Ce jour est déjà passé." });
});

test("today is allowed", () => {
  expect("p" in bulkPlan({ planned_on: today, slot: "evening" }, today)).toBe(true);
});

test("an unknown slot is refused", () => {
  expect(bulkPlan({ planned_on: "2026-12-12", slot: "night" }, today)).toEqual({ error: "Choisissez matin, après-midi ou soir." });
});

test("anything that is not text is refused", () => {
  expect(bulkPlan({ planned_on: 12, slot: null }, today)).toEqual({ error: "Choisissez le jour de la livraison." });
  expect(bulkPlan(null, today)).toEqual({ error: "Choisissez le jour de la livraison." });
});
