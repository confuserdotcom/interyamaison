import { describe, expect, it } from "vitest";
import { localToUtc, utcToLocal } from "@/lib/admin/time";
import { DEMO_ENDS, demoEndsAt, isDemoEnd } from "./end";

// a time on Oujda's clock, read with the app's own time zone rules
const at = (local: string) => localToUtc(local)!;
const local = (d: Date) => utcToLocal(d.toISOString());

describe("when a demo ends (CON-310)", () => {
  it("falls at 23 h in Oujda, tonight or a few days on", () => {
    const now = at("2026-12-19T10:15");
    expect(local(demoEndsAt("tonight", now))).toBe("2026-12-19T23:00");
    expect(local(demoEndsAt("tomorrow", now))).toBe("2026-12-20T23:00");
    expect(local(demoEndsAt("days3", now))).toBe("2026-12-22T23:00");
    expect(local(demoEndsAt("days7", now))).toBe("2026-12-26T23:00");
  });
  it("never ends tonight with under an hour left: then it is tomorrow evening", () => {
    expect(local(demoEndsAt("tonight", at("2026-12-19T22:30")))).toBe("2026-12-20T23:00");
    expect(local(demoEndsAt("tonight", at("2026-12-19T21:59")))).toBe("2026-12-19T23:00");
  });
  it("crosses months and years", () => {
    expect(local(demoEndsAt("days7", at("2026-12-28T09:00")))).toBe("2027-01-04T23:00");
  });
  it("always lands inside what the database accepts: 10 minutes to 30 days ahead", () => {
    for (const c of DEMO_ENDS) for (const h of ["00:05", "12:00", "22:10", "23:59"]) {
      const now = at(`2026-12-19T${h}`);
      const ms = demoEndsAt(c, now).getTime() - now.getTime();
      expect(ms, `${c} at ${h}`).toBeGreaterThan(10 * 60_000);
      expect(ms, `${c} at ${h}`).toBeLessThan(30 * 86_400_000);
    }
  });
  it("knows its choices", () => {
    expect(isDemoEnd("days3")).toBe(true);
    expect(isDemoEnd("forever")).toBe(false);
  });
});
