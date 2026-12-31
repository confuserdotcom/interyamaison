import { describe, expect, it } from "vitest";
import { TZ, dayOf, monthOf, oujdaTime } from "./oujdaTime";

describe("Oujda's time", () => {
  it("is the time zone's own, all year, hour by hour", () => {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    for (let t = Date.UTC(2026, 0, 1, 0, 20); t < Date.UTC(2027, 0, 3); t += 5 * 3_600_000) {
      const now = new Date(t), is = oujdaTime(now), [h, m] = hour.format(now).split(":").map(Number);
      expect([is.ymd, is.min]).toEqual([day.format(now), h * 60 + m]);
    }
  });
  it("names every day as Intl does", () => {
    for (const [lang, loc] of [["fr", "fr-FR"], ["en", "en-GB"]] as const) {
      const f = new Intl.DateTimeFormat(loc, { day: "numeric", month: "long", timeZone: "UTC" });
      for (let t = Date.UTC(2028, 0, 1); t < Date.UTC(2029, 0, 1); t += 86_400_000) {
        const ymd = new Date(t).toISOString().slice(0, 10), p = f.formatToParts(t);
        expect([dayOf(ymd), monthOf(ymd, lang)]).toEqual([p.find((x) => x.type === "day")!.value.replace(/\D/g, ""), p.find((x) => x.type === "month")!.value]);
      }
    }
  });
});
