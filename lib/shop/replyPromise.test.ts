import { describe, expect, it } from "vitest";
import { BUSINESS } from "@/lib/business";
import { replyAt, replyLine } from "./replyPromise";

// Times are written as Oujda's wall clock. Morocco's offset has changed over the years (the time-zone
// data of 2026 has +0 in winter, +1 in summer), so the instant is found from the data itself, never
// a fixed offset. 2026-12-21 is a Monday, 2026-12-24 a Thursday, 2026-12-25 a Friday (closed).
function at(local: string) {
  const guess = new Date(`${local}Z`);
  const shown = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(guess).replace(" ", "T");
  return new Date(guess.getTime() - (new Date(`${shown}Z`).getTime() - guess.getTime()));
}
const H = BUSINESS.openingHours;
const fr = (iso: string) => replyLine(replyAt(at(iso), H), 2, "fr");
const en = (iso: string) => replyLine(replyAt(at(iso), H), 2, "en");

describe("the WhatsApp reply promise follows the atelier's hours (CON-390)", () => {
  it("inside the hours: a reply within the promised time", () => {
    expect(fr("2026-12-21T11:00:00")).toBe("On vous répond sur WhatsApp en moins de 2 h.");
    expect(en("2026-12-21T17:30:00")).toBe("We reply on WhatsApp within 2 hours.");
  });

  it("at the midday break: back this afternoon", () => {
    expect(fr("2026-12-21T14:00:00")).toBe("L’atelier est fermé : on vous répond dès 16 h.");
    expect(en("2026-12-21T14:00:00")).toBe("The atelier is closed: we reply from 4 pm.");
  });

  it("in the last half hour before closing, no promise that cannot hold", () => {
    expect(fr("2026-12-21T12:45:00")).toBe("L’atelier est fermé : on vous répond dès 16 h.");
    expect(fr("2026-12-21T19:40:00")).toBe("L’atelier est fermé : on vous répond demain dès 10 h 30.");
  });

  it("at night and early morning", () => {
    expect(en("2026-12-21T23:10:00")).toBe("The atelier is closed: we reply tomorrow from 10:30 am.");
    expect(fr("2026-12-22T07:00:00")).toBe("L’atelier est fermé : on vous répond dès 10 h 30.");
  });

  it("Friday is closed: Thursday evening and Friday say Saturday", () => {
    expect(fr("2026-12-24T21:00:00")).toBe("L’atelier est fermé : on vous répond samedi dès 10 h 30.");
    expect(fr("2026-12-25T12:00:00")).toBe("L’atelier est fermé : on vous répond demain dès 10 h 30.");
    expect(en("2026-12-24T21:00:00")).toBe("The atelier is closed: we reply on Saturday from 10:30 am.");
  });

  it("reads Oujda's clock, whatever the visitor's", () => {
    // the same instant: open in Oujda at 11:00, though a visitor's own clock may say anything
    expect(replyAt(at("2026-12-21T11:00:00"), H)).toEqual({ open: true });
    expect(replyAt(at("2026-12-21T10:15:00"), H)).toMatchObject({ open: false, when: "today", at: "10:30" });
  });

  it("with no hours at all, promises no time", () => {
    expect(replyLine(replyAt(at("2026-12-21T11:00:00"), []), 2, "fr")).toBe("L’atelier est fermé : on vous répond à la réouverture.");
  });
});
