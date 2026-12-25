import { describe, expect, it } from "vitest";
import { QUALITY } from "./quality";
import manifest from "./roomFiles.json";
import { ROOM_SETS, type RoomFiles, STYLE_SETS, fileUrl, pickableStyles, roomProbeUrl, roomSetUrl, setSteps, setStyle, slowNetwork } from "./roomSet";
import { ROOMS, type RoomId, type StyleId, styleIds } from "./rooms";

// the expectations below name plain files; the manifest decides the address, or NEXT_PUBLIC_ROOMS_BASE
// where it is set, as in CI (CON-259)
const u = (file: string) => fileUrl(manifest as RoomFiles, file, process.env.NEXT_PUBLIC_ROOMS_BASE || undefined);

describe("room sets", () => {
  it("the lowest step downloads the lite set, the others the full one", () => {
    expect(roomSetUrl("living", QUALITY[0])).toBe(u("living-lite.glb"));
    expect(roomSetUrl("living", QUALITY[1])).toBe(u("living.glb"));
    expect(roomSetUrl("living", QUALITY[2])).toBe(u("living.glb"));
  });

  it("a phone opens on the lite set and may move up to its step's full one; a computer opens on its step's set", () => {
    expect(setSteps(QUALITY[0].setLod, true)).toEqual({ first: "lite", then: null });
    expect(setSteps(QUALITY[1].setLod, true)).toEqual({ first: "lite", then: "full" });
    expect(setSteps(QUALITY[2].setLod, true)).toEqual({ first: "lite", then: "full" });
    expect(setSteps(QUALITY[0].setLod, false)).toEqual({ first: "lite", then: null });
    expect(setSteps(QUALITY[1].setLod, false)).toEqual({ first: "full", then: null });
    expect(setSteps(QUALITY[2].setLod, false)).toEqual({ first: "full", then: null });
  });

  it("every room has a built set and a probe", () => {
    for (const room of Object.keys(ROOMS) as RoomId[]) {
      expect(ROOM_SETS, room).toContain(room);
      expect(roomSetUrl(room, QUALITY[2])).toBe(u(`${room}.glb`));
      expect(roomProbeUrl(room)).toBe(u(`${room}-probe.hdr`));
    }
  });

  it("a tight connection waits to be asked, then gets the lite set", () => {
    for (const net of [{ saveData: true }, { saveData: true, effectiveType: "4g" }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }]) {
      expect(slowNetwork(net)).toBe(true);
      expect(roomSetUrl("living", QUALITY[2], net)).toBeNull();
      expect(roomSetUrl("living", QUALITY[2], net, true)).toBe(u("living-lite.glb"));
    }
    expect(slowNetwork({ effectiveType: "4g" })).toBe(false);
    expect(slowNetwork(undefined)).toBe(false);
  });

  it("3G gets the lite set by itself: an ordinary line called 3G must not show plain boxes", () => {
    const net = { effectiveType: "3g", saveData: false };
    expect(slowNetwork(net)).toBe(true);
    expect(roomSetUrl("living", QUALITY[2], net)).toBe(u("living-lite.glb"));
    expect(roomSetUrl("living", QUALITY[2], net, false, "riad")).toBe(u("living-riad-lite.glb"));
  });

  it("every listed set is in the manifest in both sizes, with its probe, in every style it is listed in", () => {
    const m = manifest as RoomFiles;
    for (const style of styleIds) {
      for (const room of STYLE_SETS[style]) {
        const stem = style === "moderne" ? room : `${room}-${style}`;
        for (const f of [`${stem}.glb`, `${stem}-lite.glb`, `${stem}-probe.hdr`]) {
          expect(m.files[f], f).toBeDefined();
          expect(m.files[f].bytes, f).toBeGreaterThan(0);
          expect(m.files[f].sha256, f).toMatch(/^[0-9a-f]{64}$/);
        }
      }
    }
  });

  it("the manifest says where each file is: the site, or storage under its hashed name", () => {
    const local: RoomFiles = { base: "/rooms/", files: { "living.glb": { path: "living.glb", bytes: 1, sha256: "a".repeat(64) } } };
    const stored: RoomFiles = { base: "https://x.supabase.co/storage/v1/object/public/room-sets/", files: { "living.glb": { path: "living.aaaaaaaaaaaa.glb", bytes: 1, sha256: "a".repeat(64) } } };
    expect(fileUrl(local, "living.glb")).toBe("/rooms/living.glb");
    expect(fileUrl(stored, "living.glb")).toBe("https://x.supabase.co/storage/v1/object/public/room-sets/living.aaaaaaaaaaaa.glb");
    // working offline: the plain name from the files packed into public/rooms/
    expect(fileUrl(stored, "living.glb", "/rooms/")).toBe("/rooms/living.glb");
    // a file the manifest does not list: the room drawn in code stands in
    expect(fileUrl(stored, "hall.glb")).toBeNull();
    expect(fileUrl(stored, "hall.glb", "/rooms/")).toBeNull();
  });

  it("one file per style; a room not built in a style yet shows its moderne set", () => {
    expect(STYLE_SETS.moderne).toEqual(ROOM_SETS);
    for (const style of styleIds) {
      for (const room of Object.keys(ROOMS) as RoomId[]) {
        const built = STYLE_SETS[style].includes(room);
        const stem = built && style !== "moderne" ? `${room}-${style}` : room;
        expect(setStyle(room, style)).toBe(built ? style : "moderne");
        expect(roomSetUrl(room, QUALITY[2], undefined, false, style)).toBe(u(`${stem}.glb`));
        expect(roomSetUrl(room, QUALITY[0], undefined, false, style)).toBe(u(`${stem}-lite.glb`));
        expect(roomProbeUrl(room, style)).toBe(u(`${stem}-probe.hdr`));
      }
    }
  });

  it("only styles built somewhere can be picked, moderne always", () => {
    const picked = pickableStyles();
    expect(picked[0]).toBe("moderne");
    for (const s of styleIds) expect(picked.includes(s as StyleId)).toBe(s === "moderne" || STYLE_SETS[s].length > 0);
  });
});
