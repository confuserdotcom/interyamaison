import { describe, expect, test } from "vitest";
import {
  type BalanceReminder, type DeliveryReminder, type VisitReminder,
  balanceReminderMail, deliveryReminderMail, reminderWhatsApp, timeAt, visitReminderMail,
} from "./reminders";

const nb = (s: string) => s.replace(/[  ]/g, " ");
const to = { client: "Leila Amrani", email: "leila@example.com", phone: "+212600000001", token: null };
const BAL: BalanceReminder = { ...to, subject: "o1:1", lang: "fr", nth: 1, order: "o1", number: "C-2026-0001", owed_c: 120000, delivered_at: "2026-11-19T10:00:00Z" };
const DEL: DeliveryReminder = { ...to, subject: "d1:2026-11-24", lang: "fr", order: "o1", number: "C-2026-0001", on: "2026-11-24", slot: null, city: null, install: false, owed_c: 30000 };
const VIS: VisitReminder = { ...to, subject: "a1", lang: "en", request: "r1", number: "D-2026-0001", kind: "measure", starts_at: "2026-11-24T14:30:00Z", address: "12 rue Atlas", city: "Oujda" };
const P = { atelier: "Interya", url: "https://interya.ma/suivi/abc", place: "Bd Mbarek Bekkay, Oujda" };

describe("client reminders", () => {
  test("the balance: amount, delivery day, the page; the second says it is a reminder; no page, how to pay", () => {
    const m = balanceReminderMail(BAL, P);
    expect(m.subject).toBe("Solde à régler : C-2026-0001");
    expect(nb(m.text)).toContain("Votre commande C-2026-0001 a été livrée le jeudi 19 novembre. Il reste 1 200 MAD à régler.");
    expect(m.text).toContain("https://interya.ma/suivi/abc");
    expect(m.text).toContain("Si c'est déjà fait, merci");
    expect(m.text.endsWith("L'atelier Interya")).toBe(true);
    const second = balanceReminderMail({ ...BAL, nth: 2, lang: "en" }, { ...P, url: null });
    expect(nb(second.text)).toContain("A short reminder: 1 200 MAD is still to be paid on your order C-2026-0001");
    expect(second.text).toContain("You can pay at the workshop, by transfer or in cash.");
    expect(second.text).not.toContain("http");
  });

  test("the delivery: tomorrow's day, what is left to pay, no slot or city when unknown", () => {
    const m = deliveryReminderMail(DEL, { ...P, url: null });
    expect(m.subject).toBe("Votre livraison demain (C-2026-0001)");
    expect(m.text).toContain("Nous livrons votre commande C-2026-0001 demain, mardi 24 novembre.");
    expect(nb(m.text)).toContain("Il restera 300 MAD à régler à la livraison.");
    expect(m.text).not.toContain("\n\n\n");
  });

  test("the visit: Oujda time, the client's address for measures, the showroom's for a visit", () => {
    expect(timeAt("2026-07-01T09:00:00Z")).toBe("10h00");
    const m = visitReminderMail(VIS, P);
    expect(m.subject).toBe("Measurements tomorrow at 14h30");
    expect(m.text).toContain("Hello Leila,");
    expect(m.text).toContain("(12 rue Atlas, Oujda)");
    const wa = reminderWhatsApp("visit_reminder", { ...VIS, lang: "fr", kind: "showroom" }, P);
    expect(wa).toContain("Bonjour Leila, c'est l'atelier Interya.");
    expect(wa).toContain("au showroom (Bd Mbarek Bekkay, Oujda)");
    expect(wa).not.toContain("\n");
  });
});
