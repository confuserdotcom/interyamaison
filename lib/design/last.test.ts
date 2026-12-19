import { describe, expect, it } from "vitest";
import { bareAddress, keep, readKept } from "./last";

const now = Date.UTC(2026, 11, 19, 12);
const day = 86_400_000;

describe("the last design made in this browser (CON-125)", () => {
  it("is used only when the studio's address names no design", () => {
    expect(bareAddress("")).toBe(true);
    expect(bareAddress("?")).toBe(true);
    expect(bareAddress("?utm_source=instagram&gclid=x")).toBe(true);
    expect(bareAddress("?v=2&type=neon&text=Interya")).toBe(false);
    // a room page that opens the studio in its room asked for something: never replaced
    expect(bareAddress("?r=bath")).toBe(false);
  });
  it("comes back as it was kept", () => {
    expect(readKept(keep("?v=2&type=neon&text=Interya", now), now + day)).toBe("v=2&type=neon&text=Interya");
  });
  it("is forgotten after 30 days, or when it is not one", () => {
    expect(readKept(keep("v=2&type=neon", now), now + 31 * day)).toBeNull();
    expect(readKept(keep("v=2&type=neon", now + 2 * day), now)).toBeNull();
    for (const raw of [null, "", "x", "[]", "{}", JSON.stringify({ q: 3, at: now }), JSON.stringify({ q: "", at: now }), JSON.stringify({ q: "utm_source=x", at: now }), JSON.stringify({ q: "a".repeat(7000), at: now })]) {
      expect(readKept(raw, now), String(raw).slice(0, 40)).toBeNull();
    }
  });
});
