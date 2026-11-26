import { describe, expect, test } from "vitest";
import { balancePush, briefPush, latePush, newRequestPush, reviewPush, unansweredPush, weeklyPush, whatsappPush } from "./messages";

const zero = { subject: "u:2026-12-01", user: "u", role: "staff" as const, visits: 0, deliveries: 0, unanswered: 0, late: 0, owed_c: null, reviews: null };

describe("push messages", () => {
  test("a new request: number, first name, city; no phone or e-mail", () => {
    const p = newRequestPush({ number: "D-2026-0142", name: "Salma Bennani", city: "Oujda" });
    expect(p).toEqual({ title: "Nouvelle demande D-2026-0142", body: "Salma, Oujda", url: "/admin/requests/D-2026-0142", tag: "D-2026-0142" });
    expect(newRequestPush({ number: "D-1", name: "  Karim  ", city: null }).body).toBe("Karim");
  });
  test("WhatsApp, review, digests", () => {
    expect(whatsappPush({ number: "D-2026-0007", client: "Leila Bennani" })).toMatchObject({ title: "WhatsApp · Leila", body: "Nouveau message sur la demande D-2026-0007", url: "/admin/requests/D-2026-0007" });
    expect(reviewPush({ order: "C-2026-0003", stars: 4 })).toMatchObject({ title: "Nouvel avis ★★★★☆", body: "Commande C-2026-0003", url: "/admin/reviews" });
    expect(unansweredPush(1, 24).body).toBe("1 demande attend une réponse depuis plus de 24 h");
    expect(unansweredPush(3, 24).body).toBe("3 demandes attendent une réponse depuis plus de 24 h");
    expect(latePush(2).url).toBe("/admin/production");
    expect(balancePush(1).body).toBe("1 commande livrée n'est pas payée en entier");
    expect(weeklyPush().url).toBe("/admin/dashboard");
  });
  test("the brief: only what is waiting; nothing when all is zero", () => {
    expect(briefPush(zero)).toBeNull();
    expect(briefPush({ ...zero, visits: 2, deliveries: 1, unanswered: 3 })).toEqual({
      title: "Aujourd'hui", body: "2 visites, 1 livraison, 3 demandes sans réponse", url: "/admin", tag: "brief",
    });
    expect(briefPush({ ...zero, role: "manager", late: 1, owed_c: 1_250_000, reviews: 1 })!.body)
      .toBe("1 commande en retard, 12 500 DH à encaisser, 1 avis à lire");
    expect(briefPush({ ...zero, role: "manager", owed_c: 0, reviews: 0 })).toBeNull();
  });
});
