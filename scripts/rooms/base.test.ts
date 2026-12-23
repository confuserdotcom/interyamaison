import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roomsBase } from "./base.mjs";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "rooms-base-"));
  mkdirSync(join(root, "lib"));
  mkdirSync(join(root, "public", "rooms"), { recursive: true });
  writeFileSync(join(root, "lib", "roomFiles.json"), JSON.stringify({ base: "https://x.supabase.co/rooms/", files: { "bath.glb": {}, "hall.glb": {} } }));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const has = (...files: string[]) => files.forEach((f) => writeFileSync(join(root, "public", "rooms", f), "x"));
const ask = (env: Record<string, string>, ok = true) => {
  const fetchFiles = vi.fn(() => ok), warn = vi.fn();
  return { base: roomsBase({ root, env, fetchFiles, warn }), fetchFiles, warn };
};

describe("roomsBase", () => {
  it("a local build serves the rooms itself, and downloads nothing it has", () => {
    has("bath.glb", "hall.glb");
    const r = ask({});
    expect(r.base).toBe("/rooms/");
    expect(r.fetchFiles).not.toHaveBeenCalled();
  });
  it("fetches only the missing files, so a set packed and not published yet is never overwritten", () => {
    has("bath.glb");
    const r = ask({});
    expect(r.base).toBe("/rooms/");
    expect(r.fetchFiles).toHaveBeenCalledWith(root, ["hall.glb"]);
  });
  it("Vercel sends visitors to storage, and downloads nothing", () => {
    const r = ask({ VERCEL: "1" });
    expect(r.base).toBe("");
    expect(r.fetchFiles).not.toHaveBeenCalled();
  });
  it("a value set by hand or by CI wins, on Vercel too", () => {
    expect(ask({ NEXT_PUBLIC_ROOMS_BASE: "/else/", VERCEL: "1" }).base).toBe("/else/");
  });
  it("offline with files missing: storage, and it says so", () => {
    const r = ask({}, false);
    expect(r.base).toBe("");
    expect(r.warn).toHaveBeenCalledOnce();
  });
});
