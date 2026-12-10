import { type DeliveryInput, isDay, isSlot } from "./plan";

/**
 * Planning the delivery of several ready orders at once (CON-124): one day and one slot for
 * all of them, in the atelier's van. Everything else (address, driver, a courier) is particular
 * to one order, so it stays on that order's own delivery form. No mirrors named means every
 * mirror of the order that has no delivery yet, as save_delivery() reads an empty list.
 */
export function bulkPlan(raw: unknown, today: string): { p: DeliveryInput } | { error: string } {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const day = typeof r.planned_on === "string" ? r.planned_on.trim() : "";
  const slot = typeof r.slot === "string" ? r.slot.trim() : "";
  if (!day) return { error: "Choisissez le jour de la livraison." };
  if (!isDay(day)) return { error: "La date n'est pas valable." };
  if (day < today) return { error: "Ce jour est déjà passé." };
  if (slot && !isSlot(slot)) return { error: "Choisissez matin, après-midi ou soir." };
  return {
    p: {
      mode: "van", planned_on: day, slot: isSlot(slot) ? slot : null, address: null, city: null, driver_id: null,
      install: false, courier: null, tracking: null, tracking_url: null, fee_c: 0, cod_c: 0, note: null, items: [],
    },
  };
}
