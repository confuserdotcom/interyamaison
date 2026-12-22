import { describe, expect, test } from "vitest";
import { BUSINESS } from "@/lib/business";
import { REPLY, closedOn, replyLine, replyPromise } from "./replyPromise";

// the atelier's real week: Saturday to Thursday 10:30–13:00 and 16:00–20:00, Friday closed.
const hours = BUSINESS.openingHours;
/**
 * The instant when Oujda's clock reads `local` ("2026-12-22 11:00"). Morocco's offset moves
 * (UTC+1, UTC+0 in Ramadan, and tzdata 2026 moves it back to UTC+0), so tests speak wall time.
 */
function oujda(local: string): Date {
  const want = local.replace(" ", ", ");
  for (let h = -3; h <= 3; h++) {
    const d = new Date(new Date(`${local.replace(" ", "T")}:00Z`).getTime() - h * 3600_000);
    const got = new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
    if (got.replace(" ", ", ") === want) return d;
  }
  throw new Error(`no instant for ${local}`);
}
const at = (local: string, closed: string[] = []) => replyPromise(hours, oujda(local), { within: 2, closed });

describe("reply promise from the real hours", () => {
  test("open now, two hours fit before the break: the quick promise", () => {
    expect(at("2026-12-22 11:00")).toEqual({ kind: "soon", within: 2 }); // Tuesday 11:00
  });

  test("open now, but the break comes first: the honest hour, counted in open time", () => {
    // Tuesday 12:30: 30 min before the break, 90 min after 16:00, so 17:30 today
    expect(at("2026-12-22 12:30")).toEqual({ kind: "by", inDays: 0, day: "tue", time: "17:30" });
  });

  test("an odd minute rounds up to the next quarter, never down", () => {
    // Tuesday 19:13: 47 min tonight, 73 min from Wednesday 10:30 = 11:43, said as 11:45
    expect(at("2026-12-22 19:13")).toEqual({ kind: "by", inDays: 1, day: "wed", time: "11:45" });
  });

  test("in the midday break: back this afternoon", () => {
    expect(at("2026-12-22 14:00")).toEqual({ kind: "back", inDays: 0, day: "tue", time: "16:00" }); // 14:00
  });

  test("closed tonight: back tomorrow morning", () => {
    expect(at("2026-12-22 21:00")).toEqual({ kind: "back", inDays: 1, day: "wed", time: "10:30" }); // 21:00
  });

  test("Thursday night: Friday is closed, back on Saturday", () => {
    expect(at("2026-12-24 21:00")).toEqual({ kind: "back", inDays: 2, day: "sat", time: "10:30" });
  });

  test("Friday: closed all day", () => {
    expect(at("2026-12-25 11:00")).toEqual({ kind: "back", inDays: 1, day: "sat", time: "10:30" });
  });

  test("a closed day (a holiday) is skipped", () => {
    // Tuesday 21:00 with Wednesday closed: back on Thursday
    expect(at("2026-12-22 21:00", ["2026-12-23"])).toEqual({ kind: "back", inDays: 2, day: "thu", time: "10:30" });
  });

  test("a holiday today: closed even inside the usual hours", () => {
    expect(at("2026-12-22 11:00", ["2026-12-22"])).toEqual({ kind: "back", inDays: 1, day: "wed", time: "10:30" });
  });

  test("the clock is read in Oujda's time zone, not the server's or UTC", () => {
    // Monday 1 June 2026, 09:45 UTC is 10:45 in Oujda (UTC+1 then): open, not "back at 10:30"
    expect(replyPromise(hours, new Date("2026-06-01T09:45:00Z"), { within: 2, closed: [] })).toEqual({ kind: "soon", within: 2 });
  });

  test("no hours at all: no promise", () => {
    expect(replyPromise([], oujda("2026-12-22 11:00"))).toBeNull();
  });
});

describe("closed days", () => {
  test("fixed dates repeat every year, full dates once", () => {
    expect(closedOn("2027-01-01", ["01-01"])).toBe(true);
    expect(closedOn("2027-03-20", ["2027-03-20"])).toBe(true);
    expect(closedOn("2028-03-20", ["2027-03-20"])).toBe(false);
  });
  test("the working config only holds valid dates", () => {
    expect(REPLY.closed.every((d) => /^(\d{4}-)?\d{2}-\d{2}$/.test(d))).toBe(true);
  });
});

describe("the line, fr and en", () => {
  test("soon", () => {
    expect(replyLine({ kind: "soon", within: 2 }, "fr")).toBe("Sur WhatsApp, on vous répond en moins de 2 h.");
    expect(replyLine({ kind: "soon", within: 2 }, "en")).toBe("On WhatsApp, we reply within 2 hours.");
  });
  test("by, today and later", () => {
    expect(replyLine({ kind: "by", inDays: 0, day: "tue", time: "17:30" }, "fr")).toBe("Sur WhatsApp, on vous répond avant 17h30.");
    expect(replyLine({ kind: "by", inDays: 0, day: "tue", time: "17:30" }, "en")).toBe("On WhatsApp, we reply by 17:30.");
    expect(replyLine({ kind: "by", inDays: 1, day: "wed", time: "11:45" }, "fr")).toBe("Sur WhatsApp, on vous répond demain avant 11h45.");
    expect(replyLine({ kind: "by", inDays: 1, day: "wed", time: "11:45" }, "en")).toBe("On WhatsApp, we reply by 11:45 tomorrow.");
  });
  test("back: today, tomorrow, a weekday", () => {
    expect(replyLine({ kind: "back", inDays: 0, day: "tue", time: "16:00" }, "fr")).toBe("L’atelier est fermé pour l’instant : on vous répond dès 16h.");
    expect(replyLine({ kind: "back", inDays: 0, day: "tue", time: "16:00" }, "en")).toBe("The atelier is closed right now: we reply from 16:00.");
    expect(replyLine({ kind: "back", inDays: 1, day: "wed", time: "10:30" }, "fr")).toBe("L’atelier est fermé pour l’instant : on vous répond dès demain 10h30.");
    expect(replyLine({ kind: "back", inDays: 2, day: "sat", time: "10:30" }, "en")).toBe("The atelier is closed right now: we reply from Saturday 10:30.");
    expect(replyLine({ kind: "back", inDays: 2, day: "sat", time: "10:30" }, "fr")).toBe("L’atelier est fermé pour l’instant : on vous répond dès samedi 10h30.");
  });
});
