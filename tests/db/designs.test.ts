// Saved designs (CON-18, ADR 0001): reached only by their token; nobody lists them; the team reads them.
import { describe, expect, it } from "vitest";
import { anon, makeUser, service, signedIn } from "./clients";

const doc = (extra: Record<string, unknown> = {}) => ({
  v: 1, room: "living", wall: "cream", floor: "oak", decor: "styled", style: "modern", ww: 400, wh: 270,
  items: [{ piece: { kind: "neon", text: "salam", font: "script", color: "warm", width: 90, backing: "clear", outdoor: false, glow: 1 }, at: { x: 0, y: 150 }, rot: 0 }],
  ...extra,
});

// each test calls with its own made-up visitor hash, so the per-visitor limit never trips between tests
const ip = () => `test-${Math.random().toString(36).slice(2)}`;

async function save(d: unknown = doc(), contact?: string) {
  const { data, error } = await anon().rpc("save_design", { p_doc: d, p_contact: contact ?? null, p_ip_hash: ip() });
  return { token: data as string | null, error };
}

describe("designs", () => {
  it("a visitor saves a design and gets a 64-hex token", async () => {
    const { token, error } = await save();
    expect(error).toBeNull();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("the token opens the design; a wrong or malformed token opens nothing", async () => {
    const { token } = await save(doc({ room: "bedroom" }));
    const { data } = await anon().rpc("open_design", { p_token: token });
    expect(data.document).toMatchObject({ v: 1, room: "bedroom" });
    expect(data.updated_at).toBeTruthy();

    const wrong = token!.slice(0, 63) + (token!.endsWith("0") ? "1" : "0");
    expect((await anon().rpc("open_design", { p_token: wrong })).data).toBeNull();
    expect((await anon().rpc("open_design", { p_token: "' or 1=1 --" })).data).toBeNull();
    expect((await anon().rpc("open_design", { p_token: "" })).data).toBeNull();
  });

  it("nobody outside the team can list or read the table", async () => {
    await save();
    const a = await anon().from("designs").select("*");
    expect(a.error ?? a.data?.length === 0).toBeTruthy();
    const ins = await anon().from("designs").insert({ token: "a".repeat(64), document: doc() });
    expect(ins.error).not.toBeNull();

    const artisan = await signedIn(await makeUser("artisan"));
    const r = await artisan.from("designs").select("id");
    expect(r.error ?? r.data?.length === 0).toBeTruthy();
  });

  it("the team reads designs, but cannot write them directly", async () => {
    const { token } = await save(doc(), "0600000000");
    const manager = await signedIn(await makeUser("manager"));
    const { data, error } = await manager.from("designs").select("token, contact, document").eq("token", token!);
    expect(error).toBeNull();
    expect(data).toEqual([expect.objectContaining({ contact: "0600000000" })]);

    const upd = await manager.from("designs").update({ contact: "x" }).eq("token", token!).select();
    expect(upd.error ?? upd.data?.length === 0).toBeTruthy();
  });

  it("update_design saves over the same link; a wrong token changes nothing", async () => {
    const { token } = await save();
    const u = await anon().rpc("update_design", { p_token: token, p_doc: doc({ style: "riad" }), p_ip_hash: ip() });
    expect(u.error).toBeNull();
    expect(u.data).toBe(true);
    expect((await anon().rpc("open_design", { p_token: token })).data.document.style).toBe("riad");

    const miss = await anon().rpc("update_design", { p_token: "f".repeat(64), p_doc: doc(), p_ip_hash: ip() });
    expect(miss.data).toBe(false);
  });

  it("refuses what is not a version-1 design, and anything too big", async () => {
    for (const bad of [null, "x", [], { v: 2, items: [{}] }, { v: 1 }, { v: 1, items: [] }, { v: 1, items: Array(51).fill({}) }, doc({ junk: "x".repeat(70_000) })]) {
      const { error } = await save(bad);
      expect(error, JSON.stringify(bad)?.slice(0, 40)).not.toBeNull();
    }
    // nor can update_design turn a good one bad
    const { token } = await save();
    const u = await anon().rpc("update_design", { p_token: token, p_doc: { v: 1, items: [] }, p_ip_hash: ip() });
    expect(u.error).not.toBeNull();
  });

  it("holds a visitor back after 30 saves an hour", async () => {
    const me = ip();
    let last;
    for (let i = 0; i < 31; i++) last = await anon().rpc("save_design", { p_doc: doc(), p_ip_hash: me });
    expect(last!.error?.message).toMatch(/rate_limited/);
    // someone else is not held back
    expect((await save()).error).toBeNull();
  });

  it("the rate-limit helper is not callable from outside", async () => {
    const { error } = await anon().rpc("design_rate", { p_ip_hash: "x" });
    expect(error).not.toBeNull();
    // service role still sees everything (admin tools, back-ups)
    expect((await service().from("designs").select("id").limit(1)).error).toBeNull();
  });
});

describe("design versions (CON-215)", () => {
  const versions = async (token: string) => {
    const { data: d } = await service().from("designs").select("id").eq("token", token).single();
    const { data } = await service().from("design_versions").select("version, document").eq("design_id", d!.id).order("version");
    return { id: d!.id as string, rows: data! };
  };
  const again = (token: string, d: unknown) => anon().rpc("update_design", { p_token: token, p_doc: d, p_ip_hash: ip() });

  it("every save is kept; saving the same thing again adds nothing; the link opens the latest", async () => {
    const { token } = await save(doc({ style: "modern" }));
    await again(token!, doc({ style: "riad" }));
    await again(token!, doc({ style: "riad" }));
    await again(token!, doc({ style: "modern" }));
    const { rows } = await versions(token!);
    expect(rows.map((r) => [r.version, r.document.style])).toEqual([[1, "modern"], [2, "riad"], [3, "modern"]]);
    expect((await anon().rpc("open_design", { p_token: token })).data.document.style).toBe("modern");
  });

  it("two saves at once take two numbers", async () => {
    const { token } = await save();
    const r = await Promise.all(["a", "b", "c", "d"].map((style) => again(token!, doc({ style }))));
    expect(r.every((x) => !x.error && x.data === true)).toBe(true);
    expect((await versions(token!)).rows.map((x) => x.version)).toEqual([1, 2, 3, 4, 5]);
  });

  it("visitors and the workshop cannot read them, the team can", async () => {
    const { token } = await save();
    const { id } = await versions(token!);
    const of = async (c: ReturnType<typeof anon>) => c.from("design_versions").select("version").eq("design_id", id);
    for (const c of [anon(), await signedIn(await makeUser("artisan"))]) {
      const r = await of(c);
      expect(r.error ?? r.data?.length === 0).toBeTruthy();
    }
    expect((await of(await signedIn(await makeUser("staff")))).data).toEqual([{ version: 1 }]);
  });

  it("nobody writes, changes or removes one, not even the server; a design's removal takes them along", async () => {
    const { token } = await save();
    const { id } = await versions(token!);
    const staff = await signedIn(await makeUser("manager"));
    const row = { design_id: id, version: 9, document: doc() };
    for (const c of [anon(), staff]) {
      expect((await c.from("design_versions").insert(row)).error).not.toBeNull();
      expect((await c.from("design_versions").update({ document: doc() }).eq("design_id", id)).error).not.toBeNull();
      expect((await c.from("design_versions").delete().eq("design_id", id)).error).not.toBeNull();
    }
    expect((await service().from("design_versions").update({ document: doc({ style: "x" }) }).eq("design_id", id)).error?.message).toMatch(/never changed/);
    expect((await service().from("designs").delete().eq("id", id)).error).toBeNull();
    expect((await service().from("design_versions").select("version").eq("design_id", id)).data).toEqual([]);
  });
});
