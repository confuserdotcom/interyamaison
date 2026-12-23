import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let owner: TestUser, manager: TestUser, staff: TestUser;
const facts = async () => (await service().from("business_facts").select("*").eq("id", 1).single()).data!;

beforeAll(async () => {
  owner = await makeUser("owner", "Propriétaire Test");
  manager = await makeUser("manager", "Gérant Test");
  staff = await makeUser("staff", "Staff Test");
});

describe("business facts", () => {
  test("anyone can read them", async () => {
    const { data } = await anon().from("business_facts").select("name, city").eq("id", 1).single();
    expect(data).toEqual({ name: "Interya", city: "Oujda" });
  });

  test("visitors and staff cannot change them", async () => {
    const before = await facts();
    await anon().from("business_facts").update({ city: "Rabat" }).eq("id", 1);
    const s = await signedIn(staff);
    await s.from("business_facts").update({ city: "Rabat" }).eq("id", 1);
    expect((await facts()).city).toBe(before.city);
  });

  test("the manager cannot; only the owner changes them", async () => {
    const before = await facts();
    const g = await signedIn(manager);
    await g.from("business_facts").update({ city: "Rabat" }).eq("id", 1);
    expect((await facts()).city).toBe(before.city);
  });

  test("the owner can, and version, author and history follow", async () => {
    const before = await facts();
    const m = await signedIn(owner);
    const { data } = await m.from("business_facts").update({ street: "Test street" })
      .eq("id", 1).eq("version", before.version).select("version, updated_by, street").single();
    expect(data).toEqual({ version: before.version + 1, updated_by: owner.id, street: "Test street" });
    const { data: log } = await m.from("activity").select("actor, action, before, after")
      .eq("table_name", "business_facts").order("id", { ascending: false }).limit(1).single();
    expect(log!.actor).toBe(owner.id);
    expect(log!.action).toBe("update");
    expect((log!.before as { street: string }).street).toBe(before.street);
    expect((log!.after as { street: string }).street).toBe("Test street");
    await m.from("business_facts").update({ street: before.street }).eq("id", 1);
  });

  test("the home page's film: everyone reads it, only the owner picks it, by a plain key (CON-424)", async () => {
    const before = (await facts()).hero_film;
    const read = await anon().from("business_facts").select("hero_film").eq("id", 1).single();
    expect(read.error).toBeNull();
    await anon().from("business_facts").update({ hero_film: "test-film" }).eq("id", 1);
    for (const who of [staff, manager]) await (await signedIn(who)).from("business_facts").update({ hero_film: "test-film" }).eq("id", 1);
    expect((await facts()).hero_film).toBe(before);
    const o = await signedIn(owner);
    expect((await o.from("business_facts").update({ hero_film: "test-film" }).eq("id", 1).select("hero_film").single()).data).toEqual({ hero_film: "test-film" });
    expect((await o.from("business_facts").update({ hero_film: "../else.mp4" }).eq("id", 1)).error?.code).toBe("23514");
    await service().from("business_facts").update({ hero_film: before }).eq("id", 1);
  });

  test("nobody but the trigger sets version, author or id", async () => {
    const m = await signedIn(manager);
    for (const patch of [{ version: 999 }, { updated_by: staff.id }, { updated_at: "2000-01-01T00:00:00Z" }, { id: 2 }]) {
      const { error } = await m.from("business_facts").update(patch).eq("id", 1);
      expect(error?.code).toBe("42501");
    }
    const s = await signedIn(manager);
    const { error } = await s.from("profiles").update({ id: staff.id, version: 5 }).eq("id", manager.id);
    expect(error?.code).toBe("42501");
  });

  test("nobody signed in can add or delete the facts row", async () => {
    const m = await signedIn(manager);
    expect((await m.from("business_facts").insert({ name: "X", email: "x@x.test", city: "X", week: {} })).error).not.toBeNull();
    await m.from("business_facts").delete().eq("id", 1);
    expect((await facts()).name).toBe("Interya");
  });

  test("the manager's password alone is not enough", async () => {
    const before = await facts();
    const half = await signedIn(manager, { secondStep: false });
    const { data } = await half.from("business_facts").update({ city: "Rabat" }).eq("id", 1).select("id");
    expect(data).toEqual([]);
    expect((await facts()).city).toBe(before.city);
    expect((await half.from("activity").select("id")).data).toEqual([]);
    await half.from("profiles").update({ role: "manager" }).eq("id", staff.id);
    expect((await service().from("profiles").select("role").eq("id", staff.id).single()).data!.role).toBe("staff");
  });

  test("a stale save changes nothing", async () => {
    const before = await facts();
    const m = await signedIn(manager);
    const { data } = await m.from("business_facts").update({ city: "Rabat" })
      .eq("id", 1).eq("version", before.version - 1).select("id");
    expect(data).toEqual([]);
    expect((await facts()).city).toBe(before.city);
  });
});

describe("profiles", () => {
  test("visitors are refused", async () => {
    const { data, error } = await anon().from("profiles").select("id");
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
  });

  test("staff see names but cannot promote themselves", async () => {
    const s = await signedIn(staff);
    const { data } = await s.from("profiles").select("id").eq("id", manager.id);
    expect(data).toHaveLength(1);
    await s.from("profiles").update({ role: "manager" }).eq("id", staff.id);
    const { data: me } = await service().from("profiles").select("role").eq("id", staff.id).single();
    expect(me!.role).toBe("staff");
  });

  test("a deactivated person loses access at once", async () => {
    const extra = await makeUser("staff", "Ex Staff");
    const s = await signedIn(extra);
    await service().from("profiles").update({ active: false }).eq("id", extra.id);
    const { data } = await s.from("profiles").select("id");
    expect(data).toEqual([]);
  });

  test("the last active owner can't be demoted or deactivated", async () => {
    const a = await makeUser("owner", "A"), b = await makeUser("owner", "B");
    const svc = service();
    const { data: others } = await svc.from("profiles").select("id").eq("role", "owner").eq("active", true).not("id", "in", `(${a.id},${b.id})`);
    const ids = (others ?? []).map((r) => r.id);
    try {
      if (ids.length) await svc.from("profiles").update({ active: false }).in("id", ids);
      expect((await svc.from("profiles").update({ role: "staff" }).eq("id", b.id)).error).toBeNull();
      const { error } = await svc.from("profiles").update({ active: false }).eq("id", a.id);
      expect(error?.message).toMatch(/at least one active owner/);
    } finally {
      if (ids.length) await svc.from("profiles").update({ active: true }).in("id", ids);
    }
  });
});

test("staff cannot read the history", async () => {
  const s = await signedIn(staff);
  const { data } = await s.from("activity").select("id");
  expect(data).toEqual([]);
});

describe("outside-service events", () => {
  test("only the manager reads them, nobody signed in writes them", async () => {
    await service().from("integration_events").insert({ service: "email", direction: "out", kind: "test", ok: true, external_id: `t-${Date.now()}` });
    const m = await signedIn(manager);
    expect((await m.from("integration_events").select("id")).data!.length).toBeGreaterThan(0);
    const s = await signedIn(staff);
    expect((await s.from("integration_events").select("id")).data).toEqual([]);
    const { error } = await m.from("integration_events").insert({ service: "x", direction: "out", kind: "x", ok: true });
    expect(error?.code).toBe("42501");
  });

  test("the same outside event is recorded once", async () => {
    const id = `dup-${Date.now()}`;
    const row = { service: "cmi", direction: "in", kind: "callback", ok: true, external_id: id };
    expect((await service().from("integration_events").insert(row)).error).toBeNull();
    expect((await service().from("integration_events").insert(row)).error?.code).toBe("23505");
  });
});
