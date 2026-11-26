import { expect, test } from "vitest";
import { visitMessage, whenText } from "./messages";

// June 2026: Oujda is at UTC+1
const AT = "2026-06-23T09:30:00.000Z";

test("the time, as people say it", () => {
  expect(whenText(AT, "fr")).toBe("mardi 23 juin à 10 h 30");
  expect(whenText(AT, "en")).toBe("Tuesday 23 June at 10:30");
});

test("a measure visit says where we come", () => {
  const m = visitMessage({ lang: "fr", client: "Salma Berrada", atelier: "Interya", kind: "measure", at: AT, address: "Rue 8, Al Qods", showroom: "Bd Mohammed V, Oujda", phone: "+212 6 61 00 00 00" });
  expect(m.subject).toBe("Prise de mesures : mardi 23 juin à 10 h 30");
  expect(m.text).toBe("Bonjour Salma,\n\nNous passons prendre les mesures : mardi 23 juin à 10 h 30, Rue 8, Al Qods.\n\nPour changer l'heure, appelez-nous ou écrivez-nous au +212 6 61 00 00 00.\n\nL'atelier Interya");
});

test("a showroom appointment says where we are; a move says so", () => {
  const m = visitMessage({ lang: "en", client: "Sam", atelier: "Interya", kind: "showroom", at: AT, moved: true, address: null, showroom: "Bd Mohammed V, Oujda", phone: null });
  expect(m.subject).toBe("Showroom appointment: Tuesday 23 June at 10:30");
  expect(m.text).toBe("Hello Sam,\n\nYour appointment has a new time: Tuesday 23 June at 10:30, Bd Mohammed V, Oujda.\n\nThe Interya workshop");
});
