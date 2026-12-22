import { statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { CLIPS, CLIP_BUDGET, type Clip, clipsFor } from "./clips";

const every = Object.values(CLIPS).flat() as Clip[];
const file = (src: string) => join(process.cwd(), "public", src);

describe("atelier clips", () => {
  test("no clip: nothing to show (the slot renders nothing)", () => {
    expect(clipsFor("miroirs", {})).toEqual([]);
  });

  test("at most three per piece", () => {
    const c: Clip = { video: "/a.mp4", poster: "/a.webp", w: 1080, h: 1350, caption: { fr: "a", en: "a" } };
    expect(clipsFor("neons", { neons: [c, c, c, c] })).toHaveLength(3);
  });

  test.each(every.map((c) => [c.video, c]))("%s: files exist, video under 1 MB, caption in fr and en", (_, c) => {
    expect(statSync(file(c.video)).size).toBeLessThanOrEqual(CLIP_BUDGET);
    expect(statSync(file(c.poster)).isFile()).toBe(true);
    expect(c.caption.fr.trim() && c.caption.en.trim()).toBeTruthy();
    expect(c.w > 0 && c.h > 0).toBe(true);
  });
});
