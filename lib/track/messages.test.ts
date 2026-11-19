import { describe, expect, test } from "vitest";
import { acceptedNotice, isMailed, linkMessage, stageMessage, trackUrl } from "./messages";

const url = trackUrl("a".repeat(64));

describe("track messages", () => {
  test("the link is the site's /suivi page", () => {
    expect(url).toMatch(/\/suivi\/a{64}$/);
  });

  test("a stage e-mail greets by first name, says the stage and carries the link", () => {
    const m = stageMessage({ lang: "fr", client: "Salma Benali", atelier: "Interya", number: "C-2026-0004", stage: "ready", url });
    expect(m.subject).toBe("Votre commande C-2026-0004 : prête");
    expect(m.text).toContain("Bonjour Salma,");
    expect(m.text).not.toContain("Benali");
    expect(m.text).toContain("est prête");
    expect(m.text).toContain(url);
    const en = stageMessage({ lang: "en", client: "Sam", atelier: "Interya", number: "C-2026-0004", stage: "out_for_delivery", url });
    expect(en.subject).toBe("Your order C-2026-0004: on its way");
    expect(en.text).toContain("on its way to you");
  });

  test("only the stages a client waits for are mailed", () => {
    expect(["confirmed", "in_production", "ready", "out_for_delivery", "delivered"].every(isMailed)).toBe(true);
    expect(["on_hold", "cancelled", "done", "received", "quoted"].some(isMailed)).toBe(false);
  });

  test("the WhatsApp link message says the stage, or just gives the link when on hold", () => {
    expect(linkMessage({ lang: "fr", client: "Salma", atelier: "Interya", number: "C-1", status: "done", url })).toContain("est livrée");
    const hold = linkMessage({ lang: "fr", client: "Salma", atelier: "Interya", number: "C-1", status: "on_hold", url });
    expect(hold).toContain("Suivez votre commande C-1");
    expect(hold).not.toContain("pause");
  });

  test("the atelier's notice names the quote and links the order", () => {
    const n = acceptedNotice({ quote: "DV-2026-0009", order: "C-2026-0004", client: "Salma", adminUrl: "https://x/admin/orders/C-2026-0004" });
    expect(n.subject).toBe("Devis DV-2026-0009 accepté par le client");
    expect(n.text).toContain("https://x/admin/orders/C-2026-0004");
  });
});
