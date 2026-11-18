import { expect, test } from "vitest";
import { dayKey, formatDateTime } from "./time";

test("summer time in Morocco is UTC+1", () => expect(formatDateTime("2026-07-01T12:00:00Z")).toBe("01/07/2026 13:00"));
test("during Ramadan 2026 Morocco is UTC+0", () => expect(formatDateTime("2026-03-01T12:00:00Z")).toBe("01/03/2026 12:00"));
test("a day starts at midnight in Oujda, not in UTC", () => {
  expect(dayKey("2026-07-01T23:30:00Z")).toBe("2026-07-02");
  expect(dayKey("2026-07-01T22:59:00Z")).toBe("2026-07-01");
});

test("a time typed in Oujda becomes the right UTC instant, in and out of Ramadan", async () => {
  const { localToUtc, utcToLocal } = await import("./time");
  // July 2026 is UTC+1; the zone's own rules decide, never a fixed offset
  expect(localToUtc("2026-07-01T13:00")?.toISOString()).toBe("2026-07-01T12:00:00.000Z");
  expect(localToUtc("2026-03-01T12:00")?.toISOString()).toBe("2026-03-01T12:00:00.000Z");
  expect(utcToLocal("2026-07-01T12:00:00Z")).toBe("2026-07-01T13:00");
  expect(localToUtc("2026-13-40T99:00")).toBeNull();
  expect(localToUtc("demain")).toBeNull();
});
