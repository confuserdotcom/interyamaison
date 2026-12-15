import { describe, expect, it } from "vitest";
import { zonesFromForm } from "./zonesForm";

const form = (rows: Record<string, string>[]) => {
  const f = new FormData();
  f.set("zone_count", String(rows.length));
  rows.forEach((r, i) => { for (const [k, v] of Object.entries(r)) f.set(`zone_${i}_${k}`, v); });
  return f;
};
const oujda = { id: "oujda", fr: "Oujda — livré et posé", en: "Oujda — delivered and hung", price: "0", min: "0", max: "2", hang: "on" };

describe("zonesFromForm", () => {
  it("reads each row into a zone, keeping its id", () => {
    expect(zonesFromForm(form([oujda, { id: "maroc", fr: "Reste du Maroc", en: "", price: "150", min: "2", max: "5" }]))).toEqual({
      zones: [
        { id: "oujda", name: { fr: "Oujda — livré et posé", en: "Oujda — delivered and hung" }, price: 0, days: [0, 2], hanging: true },
        { id: "maroc", name: { fr: "Reste du Maroc", en: "Reste du Maroc" }, price: 150, days: [2, 5], hanging: false },
      ],
    });
  });

  it("makes the id of a new zone from its French name, never twice the same", () => {
    const r = zonesFromForm(form([oujda, { fr: "Oujda centre", price: "20", min: "1", max: "1" }, { fr: "Oujda centre", price: "20", min: "1", max: "1" }]));
    expect("zones" in r && r.zones.map((z) => z.id)).toEqual(["oujda", "oujda-centre", "oujda-centre-2"]);
  });

  it("refuses a missing name, a price that is not a plain number, and days that go backwards", () => {
    expect(zonesFromForm(form([{ ...oujda, fr: " " }]))).toEqual({ error: "Zone 1 : écrivez son nom en français." });
    for (const price of ["", "90 DH", "-5", "abc"]) {
      expect(zonesFromForm(form([{ ...oujda, price }]))).toEqual({ error: "Zone « Oujda — livré et posé » : le prix est un nombre positif ou zéro, en dirhams, sans unité." });
    }
    expect(zonesFromForm(form([{ ...oujda, min: "4", max: "2" }]))).toEqual({ error: "Zone « Oujda — livré et posé » : le délai maximum est plus court que le minimum." });
    expect(zonesFromForm(form([{ ...oujda, min: "-1" }]))).toEqual({ error: "Zone « Oujda — livré et posé » : les délais sont des nombres de jours, positifs ou zéro." });
  });

  it("an empty maximum takes the minimum; at least one zone is kept", () => {
    const r = zonesFromForm(form([{ ...oujda, max: "" }]));
    expect("zones" in r && r.zones[0].days).toEqual([0, 0]);
    expect(zonesFromForm(form([]))).toEqual({ error: "Gardez au moins une zone de livraison." });
  });

  it("skips index gaps left by a removed row and never reads past zone_count", () => {
    const f = form([oujda]);
    f.set("zone_count", "3");
    f.set("zone_2_id", "maroc"); f.set("zone_2_fr", "Maroc"); f.set("zone_2_price", "150"); f.set("zone_2_min", "2"); f.set("zone_2_max", "5");
    f.set("zone_9_fr", "ignorée");
    const r = zonesFromForm(f);
    expect("zones" in r && r.zones.map((z) => z.id)).toEqual(["oujda", "maroc"]);
  });
});
