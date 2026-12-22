import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { execute } from "./execute";
import { command } from "./types";

const probe = (cap: "catalogue.write" | "pricing.override") => {
  const run = vi.fn(async (_ctx: unknown, i: { n: number }) => ({ ok: true as const, value: i.n * 2 }));
  return { run, cmd: command<{ n: number }, number>({ name: "test.probe", cap, rung: "read", label: { fr: "Essai", en: "Probe" }, input: z.object({ n: z.number() }), run }) };
};

describe("execute", () => {
  it("answers instead of redirecting a signed-out caller, and does not run", async () => {
    const { cmd, run } = probe("catalogue.write");
    expect(await execute(cmd, { n: 1 }, fakeCtx({ role: null }).ctx)).toEqual({ ok: false, refused: "login" });
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a role without the capability, before looking at the input", async () => {
    const { cmd, run } = probe("catalogue.write");
    expect(await execute(cmd, { wrong: true }, fakeCtx({ role: "artisan" }).ctx)).toEqual({ ok: false, refused: "denied" });
    expect(run).not.toHaveBeenCalled();
  });

  it("asks for the second step when the capability needs it", async () => {
    const { cmd, run } = probe("pricing.override");
    expect(await execute(cmd, { n: 1 }, fakeCtx({ role: "manager", aal2: false }).ctx)).toEqual({ ok: false, refused: "mfa" });
    expect(run).not.toHaveBeenCalled();
  });

  it("names the wrong fields of a malformed input, without their values", async () => {
    const { cmd, run } = probe("catalogue.write");
    const o = await execute(cmd, { n: "secret-value" }, fakeCtx().ctx);
    expect(o).toEqual({ ok: false, malformed: ["n: invalid_type"] });
    expect(JSON.stringify(o)).not.toContain("secret-value");
    expect(run).not.toHaveBeenCalled();
  });

  it("runs with the parsed input when everything holds", async () => {
    const { cmd, run } = probe("pricing.override");
    expect(await execute(cmd, { n: 21, extra: "dropped" }, fakeCtx({ role: "owner" }).ctx)).toEqual({ ok: true, value: 42 });
    expect(run.mock.calls[0][1]).toEqual({ n: 21 });
  });
});
