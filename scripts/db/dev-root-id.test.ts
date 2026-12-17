import { describe, expect, it } from "vitest";
import { devRootId } from "./dev-root-id.mjs";

describe("devRootId", () => {
  it("keeps the shared root when DEV_ROOT is not set", () => {
    expect(devRootId(undefined)).toEqual({ email: "root@interya.local", file: ".dev-root.json" });
    expect(devRootId("")).toEqual({ email: "root@interya.local", file: ".dev-root.json" });
  });

  it("gives each session its own account and file", () => {
    expect(devRootId("con-123")).toEqual({ email: "root-con-123@interya.local", file: ".dev-root-con-123.json" });
  });

  it("reads issue ids written in capitals the same way", () => {
    expect(devRootId("CON-93")).toEqual({ email: "root-con-93@interya.local", file: ".dev-root-con-93.json" });
  });

  it("refuses a name that could leave the folder or break the address", () => {
    for (const bad of ["../x", "a/b", "a b", "a@b", "x".repeat(41)]) expect(() => devRootId(bad)).toThrow(/DEV_ROOT/);
  });
});
