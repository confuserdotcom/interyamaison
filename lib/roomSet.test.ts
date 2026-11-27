import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { QUALITY } from "./quality";
import { ROOM_SETS, roomProbeUrl, roomSetUrl, slowNetwork } from "./roomSet";

describe("room sets", () => {
  it("the lowest step downloads the lite set, the others the full one", () => {
    expect(roomSetUrl("living", QUALITY[0])).toBe("/rooms/living-lite.glb");
    expect(roomSetUrl("living", QUALITY[1])).toBe("/rooms/living.glb");
    expect(roomSetUrl("living", QUALITY[2])).toBe("/rooms/living.glb");
  });

  it("a room without a built set stays in code", () => {
    expect(roomSetUrl("shop", QUALITY[2])).toBeNull();
    expect(roomProbeUrl("shop")).toBeNull();
  });

  it("a slow connection waits to be asked, then gets the lite set", () => {
    for (const net of [{ saveData: true }, { effectiveType: "3g" }, { effectiveType: "slow-2g" }]) {
      expect(slowNetwork(net)).toBe(true);
      expect(roomSetUrl("living", QUALITY[2], net)).toBeNull();
      expect(roomSetUrl("living", QUALITY[2], net, true)).toBe("/rooms/living-lite.glb");
    }
    expect(slowNetwork({ effectiveType: "4g" })).toBe(false);
    expect(slowNetwork(undefined)).toBe(false);
  });

  it("every listed set is on disk in both sizes, with its probe", () => {
    for (const room of ROOM_SETS) {
      for (const f of [`${room}.glb`, `${room}-lite.glb`, `${room}-probe.hdr`]) {
        expect(existsSync(join(process.cwd(), "public", "rooms", f)), f).toBe(true);
      }
    }
  });
});
