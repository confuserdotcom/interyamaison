import { describe, expect, it } from "vitest";
import { DEVICE_COOKIE, deviceKey } from "./device";

const jarOf = (value?: string) => {
  const set: Array<[string, string, Record<string, unknown>]> = [];
  return { set, jar: { get: () => (value === undefined ? undefined : { value }), set: (n: string, v: string, o: Record<string, unknown>) => set.push([n, v, o]) } };
};

describe("deviceKey (CON-394)", () => {
  it("keeps a valid key and sets nothing", () => {
    const k = "0b9e3f1c-4a2d-4e7b-9c1a-2f3e4d5c6b7a";
    const { jar, set } = jarOf(k);
    expect(deviceKey(jar)).toBe(k);
    expect(set).toHaveLength(0);
  });
  it("gives a new browser a key in an httpOnly cookie for a year", () => {
    const { jar, set } = jarOf();
    const k = deviceKey(jar);
    expect(set).toEqual([[DEVICE_COOKIE, k, expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 })]]);
  });
  it("replaces a forged or overlong value", () => {
    const { jar, set } = jarOf("x".repeat(5000));
    expect(deviceKey(jar)).toMatch(/^[0-9a-f]{8}-/);
    expect(set).toHaveLength(1);
  });
  it("still returns a key where cookies can't be set", () => {
    const jar = { get: () => undefined, set: () => { throw new Error("read-only"); } };
    expect(deviceKey(jar)).toMatch(/^[0-9a-f-]{36}$/);
  });
});
