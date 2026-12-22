import { describe, expect, it } from "vitest";
import { ATELIER_AT_ONCE, UNDATED_LEAD_DAYS, suggestSlot } from "./slotSuggestion";

// Tuesday 22 December 2026; this week's Monday is 21 December
const today = "2026-12-22";
const row = (status: string, due_on: string | null, created_at = "2026-12-15T10:00:00Z") => ({ status, due_on, created_at });

describe("suggestSlot", () => {
  it("holds the three pieces at once it was written for", () => {
    // the rule below is written for this number: a change here is a change the owner must hear about
    expect(ATELIER_AT_ONCE).toBe(3);
    expect(UNDATED_LEAD_DAYS).toBe(10);
  });

  it("is this week when the atelier holds fewer orders than it can make at once", () => {
    expect(suggestSlot([], today)).toEqual({ monday: "2026-12-21", counted: 0, skipped: 0 });
    expect(suggestSlot([row("in_production", "2027-01-20"), row("confirmed", "2027-02-03")], today))
      .toEqual({ monday: "2026-12-21", counted: 2, skipped: 0 });
  });

  it("matches a hand-made board: the week after the third-latest promised date", () => {
    // the production board, by hand:
    //   C-101 En fabrication, promised Thu 24 Dec   (week of 21 Dec)
    //   C-102 En fabrication, promised Wed 30 Dec   (week of 28 Dec)
    //   C-103 À lancer,       promised Fri 8 Jan    (week of 4 Jan)
    //   C-104 À lancer,       promised Tue 12 Jan   (week of 11 Jan)
    //   C-105 À lancer,       no date, entered 18 Dec: counted as 18 + 10 = 28 Dec (week of 28 Dec)
    //   C-106 En pause,       promised 1 Feb        (paused: it holds no bench)
    //   C-107 Prête,          promised 20 Dec       (made: it holds no bench)
    // Busy per week, counting orders whose date falls in that week or later:
    //   21 Dec: 5, 28 Dec: 4, 4 Jan: 2 -> the first week with a free bench (fewer than 3) is 4 Jan
    const board = [
      row("in_production", "2026-12-24"),
      row("in_production", "2026-12-30"),
      row("confirmed", "2027-01-08"),
      row("confirmed", "2027-01-12"),
      row("confirmed", null, "2026-12-18T09:00:00Z"),
      row("on_hold", "2027-02-01"),
      row("ready", "2026-12-20"),
    ];
    expect(suggestSlot(board, today)).toEqual({ monday: "2027-01-04", counted: 5, skipped: 0 });
  });

  it("counts a late order as still holding this week, never a week gone by", () => {
    const late = [row("in_production", "2026-12-01"), row("in_production", "2026-12-10"), row("confirmed", "2026-12-15")];
    expect(suggestSlot(late, today)).toEqual({ monday: "2026-12-28", counted: 3, skipped: 0 });
  });

  it("lets a pile of late orders push the week out: each needs a bench for about a week", () => {
    // seven late orders, all "this week" by their dates; three benches make them in 7 / 3 = 2 full
    // weeks (21 and 28 Dec), so the first free week is 4 Jan, not 28 Dec
    const late = Array.from({ length: 7 }, () => row("confirmed", "2026-12-01"));
    expect(suggestSlot(late, today)).toEqual({ monday: "2027-01-04", counted: 7, skipped: 0 });
    // six fill exactly two weeks too
    expect(suggestSlot(late.slice(0, 6), today)?.monday).toBe("2027-01-04");
    // five: one full week and a free bench in the next
    expect(suggestSlot(late.slice(0, 5), today)?.monday).toBe("2026-12-28");
  });

  it("counts an old undated order as still holding this week, like a late one", () => {
    // entered in November with no date: 2 Nov + 10 days is gone by, but the piece is still in the workshop
    const board = [row("confirmed", null, "2026-11-02T09:00:00Z"), row("confirmed", "2026-12-23"), row("confirmed", "2026-12-24")];
    // ends: 22 Dec (today), 23 Dec, 24 Dec -> 21 Dec: 3 busy, 28 Dec: 0 -> 28 Dec
    expect(suggestSlot(board, today)).toEqual({ monday: "2026-12-28", counted: 3, skipped: 0 });
  });

  it("leaves out a row it cannot read, and says how many", () => {
    const board = [row("confirmed", "not a day"), row("confirmed", null, "garbage"), row("in_production", "2027-01-05")];
    expect(suggestSlot(board, today)).toEqual({ monday: "2026-12-21", counted: 1, skipped: 2 });
  });

  it("gives nothing when today cannot be read", () => {
    expect(suggestSlot([], "")).toBeNull();
  });
});
