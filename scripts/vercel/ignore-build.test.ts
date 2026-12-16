import { describe, expect, it } from "vitest";
import { skip } from "./ignore-build.mjs";

describe("skip a preview build", () => {
  it("skips a preview where only the docs changed", () => {
    expect(skip({ env: "preview", files: ["docs/status/log/2026-12-16-con-247.md", "docs/architecture/overview.md", "AGENTS.md"] })).toBe(true);
  });

  it("builds a preview that touches anything else", () => {
    expect(skip({ env: "preview", files: ["docs/STATUS.md", "components/studio/Studio.tsx"] })).toBe(false);
    // markdown outside docs/ and the top folder can ship with the site (public/) or feed it
    expect(skip({ env: "preview", files: ["public/materials/LICENSES.md"] })).toBe(false);
    expect(skip({ env: "preview", files: ["app/fonts/README.md"] })).toBe(false);
  });

  it("always builds production", () => {
    expect(skip({ env: "production", files: ["docs/STATUS.md"] })).toBe(false);
  });

  it("builds when it cannot tell what changed", () => {
    expect(skip({ env: "preview", files: null })).toBe(false);
    expect(skip({ env: "preview", files: [] })).toBe(false);
  });
});
