import { describe, expect, test } from "vitest";
import { type DeliveryNoteData, deliveryNotePdf } from "./delivery";

// the smallest valid PNG: one transparent pixel
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const d: DeliveryNoteData = {
  number: "C-2026-0012", issuedOn: "2026-11-19", mode: "courier", plannedOn: "2026-11-20", slot: null, install: false,
  courier: "Amana", tracking: "AM123456789MA", collect_c: 150050,
  client: { name: "Karim Idrissi", phone: "06 00 00 00 00", address: "Rue des Orangers, Maârif", city: "Casablanca" },
  items: [{ label: "Miroir arche, laiton brossé", qty: 1 }, { label: "Miroir rond sans cadre", qty: 2 }],
  atelier: { name: "Interya", city: "Oujda", phones: ["+212 713-520615"] },
  signed: null,
};

describe("deliveryNotePdf", () => {
  test("a courier parcel with cash to collect, and a signed van delivery", async () => {
    for (const x of [d, { ...d, mode: "van" as const, courier: null, tracking: null, slot: "Matin", install: true, collect_c: 0, signed: { by: "Karim", at: "20/11/2026 10:30", png: PIXEL } }]) {
      const b = await deliveryNotePdf(x);
      expect(b.subarray(0, 5).toString()).toBe("%PDF-");
      expect(b.length).toBeGreaterThan(5000);
    }
  }, 30_000);
});
