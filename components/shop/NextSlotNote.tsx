import { type NextSlot, slotLine } from "@/lib/shop/nextSlot";

/**
 * "Prochain départ en fabrication : semaine du 12 janvier." (CON-388), or nothing at all when the
 * owner set nothing, the week is over or it was not updated for 14 days. Read at render time, so a
 * cached page (10 minutes) never says it for longer than that.
 */
export function NextSlotNote({ slot, lang, cart = false }: { slot: NextSlot | undefined; lang: "fr" | "en"; cart?: boolean }) {
  const line = slotLine(slot, lang, new Date(), cart);
  return line ? <p className="buy-note next-slot" data-next-slot>{line}</p> : null;
}
