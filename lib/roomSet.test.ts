import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { QUALITY } from "./quality";
import { ROOM_SETS, STYLE_SETS, pickableStyles, roomProbeUrl, roomSetUrl, setStyle, slowNetwork } from "./roomSet";
import { ROOMS, type RoomId, type StyleId, styleIds } from "./rooms";

describe("room sets", () => {
  it("the lowest step downloads the lite set, the others the full one", () => {
    expect(roomSetUrl("living", QUALITY[0])).toBe("/rooms/living-lite.glb");
    expect(roomSetUrl("living", QUALITY[1])).toBe("/rooms/living.glb");
    expect(roomSetUrl("living", QUALITY[2])).toBe("/rooms/living.glb");
  });

  it("every room has a built set and a probe", () => {
    for (const room of Object.keys(ROOMS) as RoomId[]) {
      expect(ROOM_SETS, room).toContain(room);
      expect(roomSetUrl(room, QUALITY[2])).toBe(`/rooms/${room}.glb`);
      expect(roomProbeUrl(room)).toBe(`/rooms/${room}-probe.hdr`);
    }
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

  it("every listed set is on disk in both sizes, with its probe, in every style it is listed in", () => {
    for (const style of styleIds) {
      for (const room of STYLE_SETS[style]) {
        const stem = style === "moderne" ? room : `${room}-${style}`;
        for (const f of [`${stem}.glb`, `${stem}-lite.glb`, `${stem}-probe.hdr`]) {
          expect(existsSync(join(process.cwd(), "public", "rooms", f)), f).toBe(true);
        }
      }
    }
  });

  it("one file per style; a room not built in a style yet shows its moderne set", () => {
    expect(STYLE_SETS.moderne).toEqual(ROOM_SETS);
    for (const style of styleIds) {
      for (const room of Object.keys(ROOMS) as RoomId[]) {
        const built = STYLE_SETS[style].includes(room);
        const stem = built && style !== "moderne" ? `${room}-${style}` : room;
        expect(setStyle(room, style)).toBe(built ? style : "moderne");
        expect(roomSetUrl(room, QUALITY[2], undefined, false, style)).toBe(`/rooms/${stem}.glb`);
        expect(roomSetUrl(room, QUALITY[0], undefined, false, style)).toBe(`/rooms/${stem}-lite.glb`);
        expect(roomProbeUrl(room, style)).toBe(`/rooms/${stem}-probe.hdr`);
      }
    }
  });

  it("only styles built somewhere can be picked, moderne always", () => {
    const picked = pickableStyles();
    expect(picked[0]).toBe("moderne");
    for (const s of styleIds) expect(picked.includes(s as StyleId)).toBe(s === "moderne" || STYLE_SETS[s].length > 0);
  });
});
