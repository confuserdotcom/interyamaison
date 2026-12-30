import { describe, expect, it } from "vitest";
import { DEFAULT_SPEC as BASE, fromQuery } from "../mirror";
import { NO_OPTIONS_OFF, allowed, cleanOff, offPatch } from "./options";
import { DEFAULT_SETTINGS, mergeDeep } from "./settings";

// the links' own default is the older, wider frame: what the studio shows is the thin strip
const DEFAULT_SPEC = { ...BASE, thickness: "thin" as const };

describe("configurator options off", () => {
  it("keeps known ids only, once", () => {
    expect(cleanOff({ shape: ["sun", "sun", "hexagon", 3], frame: "oak", glass: ["smoked"] })).toEqual({ ...NO_OPTIONS_OFF, shape: ["sun"], glass: ["smoked"] });
    expect(cleanOff(null)).toEqual(NO_OPTIONS_OFF);
  });

  it("takes a group with everything off as all on", () => {
    expect(cleanOff({ glass: ["clear", "bronze", "smoked"] }).glass).toEqual([]);
  });

  it("lists what is still on, in order", () => {
    expect(allowed("frame", { ...NO_OPTIONS_OFF, frame: ["brass", "none"] })).toEqual(["silver", "black"]);
  });

  it("moves off what is no longer made: anti-fog, a wooden frame, a frame wider than the glass (CON-167)", () => {
    const old = fromQuery(new URLSearchParams("s=round&w=90&h=90&f=oak&fo=square&fd=1&fog=1"));
    const now = { ...old, ...offPatch(old, NO_OPTIONS_OFF) };
    expect(now).toMatchObject({ shape: "round", frame: "brass", fo: "follow", width: 70, height: 70, antifog: false, double: false, thickness: "thin" });
    expect(offPatch(now, NO_OPTIONS_OFF)).toEqual({});
  });

  it("moves a configuration off switched-off choices", () => {
    const off = { ...NO_OPTIONS_OFF, shape: ["arch" as const], frame: ["brass" as const], led: ["none" as const] };
    expect(offPatch(DEFAULT_SPEC, off)).toEqual({ shape: "round", custom: null, frame: "silver", led: "back" });
    expect(offPatch(DEFAULT_SPEC, NO_OPTIONS_OFF)).toEqual({});
  });

  it("leaves a drawn shape alone unless the shape changes", () => {
    expect(offPatch({ ...DEFAULT_SPEC, shape: "custom" }, { ...NO_OPTIONS_OFF, glass: ["clear"] })).toEqual({ glass: "bronze" });
  });

  it("is in the shop settings, empty by default, arrays taken whole", () => {
    expect(DEFAULT_SETTINGS.off).toEqual(NO_OPTIONS_OFF);
    expect(mergeDeep(DEFAULT_SETTINGS, { off: { frame: ["oak"] } }).off).toEqual({ ...NO_OPTIONS_OFF, frame: ["oak"] });
  });
});
