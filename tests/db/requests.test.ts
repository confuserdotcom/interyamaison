import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let manager: TestUser, staff: TestUser;

// a unique Moroccan mobile per test, so tests never share a client
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const submit = async (p: Record<string, unknown>) => {
  const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Client Test", lang: "fr", ...p } });
  if (error) throw error;
  return data![0] as { id: string; number: string; spam: boolean; duplicate_of: string | null };
};
const year = Number(new Intl.DateTimeFormat("en", { timeZone: "Africa/Casablanca", year: "numeric" }).format(new Date()));

beforeAll(async () => {
  manager = await makeUser("manager", "Gérant Test");
  staff = await makeUser("staff", "Staff Test");
});

describe("a request from the site", () => {
  test("gets the next number of the year and a client card", async () => {
    const p = phone();
    const a = await submit({ phone: p, message: "Un miroir arche" });
    const b = await submit({ phone: phone(), message: "Un autre" });
    expect(a.number).toMatch(new RegExp(`^D-${year}-\\d{4}$`));
    expect(Number(b.number.slice(-4))).toBe(Number(a.number.slice(-4)) + 1);
    const { data: c } = await service().from("clients").select("name, phone").eq("phone", p).single();
    expect(c).toEqual({ name: "Client Test", phone: p });
  });

  test("the same phone comes back to the same client, flagged as a duplicate within 7 days", async () => {
    const p = phone();
    const first = await submit({ phone: p });
    const again = await submit({ phone: p, email: "Repeat@Example.com", name: "Autre nom" });
    expect(again.duplicate_of).toBe(first.number);
    const { data } = await service().from("clients").select("name, email").eq("phone", p).single();
    // the card keeps the first name and only fills the missing e-mail, lower-cased
    expect(data).toEqual({ name: "Client Test", email: "repeat@example.com" });
  });

  test("with only an e-mail, the client is matched by e-mail", async () => {
    const email = `only-${Date.now()}@example.com`;
    await submit({ email });
    await submit({ email: email.toUpperCase() });
    const { count } = await service().from("clients").select("id", { count: "exact", head: true }).ilike("email", email);
    expect(count).toBe(1);
  });

  test("a JSON null design is stored as no design; a real one is kept", async () => {
    const a = await submit({ phone: phone(), design: null });
    const b = await submit({ phone: phone(), source: "configurator", design: { v: 1, query: "s=round", spec: { shape: "round" } } });
    const { data } = await service().from("requests").select("id, design").in("id", [a.id, b.id]);
    expect(data!.find((r) => r.id === a.id)!.design).toBeNull();
    expect(data!.find((r) => r.id === b.id)!.design).toMatchObject({ v: 1, query: "s=round" });
  });

  test("a request with neither phone nor e-mail is refused", async () => {
    await expect(submit({ phone: null, email: null })).rejects.toMatchObject({ code: "23514" });
  });

  test("a blocked client's request goes straight to spam", async () => {
    const p = phone();
    await submit({ phone: p });
    await service().from("clients").update({ blocked: true }).eq("phone", p);
    const r = await submit({ phone: p });
    expect(r.spam).toBe(true);
    const { data } = await service().from("requests").select("status").eq("id", r.id).single();
    expect(data!.status).toBe("spam");
  });

  test("more than 5 requests an hour from one address are refused", async () => {
    const ip_hash = `test-${Date.now()}`;
    for (let i = 0; i < 5; i++) await submit({ phone: phone(), ip_hash });
    await expect(submit({ phone: phone(), ip_hash })).rejects.toMatchObject({ message: "rate_limited" });
  });

  describe("with a studio design (CON-21)", () => {
    const doc = (style = "modern") => ({ v: 1, room: "living", style, items: [{ piece: { kind: "neon", text: "salam" }, at: { x: 0, y: 150 }, rot: 0 }] });
    const of = async (id: string) => (await service().from("requests").select("design_id, design_version").eq("id", id).single()).data!;

    test("a design not saved before is saved, and the request points at its first version", async () => {
      const r = await of((await submit({ phone: phone(), source: "configurator", design_doc: doc() })).id);
      expect(r.design_version).toBe(1);
      const { data } = await service().from("design_versions").select("document").eq("design_id", r.design_id).single();
      expect(data!.document).toEqual(doc());
    });

    test("a saved design is linked, and stays at that version when the client saves again", async () => {
      const token = (await anon().rpc("save_design", { p_doc: doc(), p_ip_hash: phone() })).data as string;
      await anon().rpc("update_design", { p_token: token, p_doc: doc("riad"), p_ip_hash: phone() });
      const { data: d } = await service().from("designs").select("id").eq("token", token).single();
      const { id } = await submit({ phone: phone(), source: "configurator", design_doc: doc("riad"), design_token: token });
      expect(await of(id)).toEqual({ design_id: d!.id, design_version: 2 });
      await anon().rpc("update_design", { p_token: token, p_doc: doc("other"), p_ip_hash: phone() });
      expect(await of(id)).toEqual({ design_id: d!.id, design_version: 2 });
      // the link now shows something else: what was sent is saved on its own, never mixed up
      const late = await of((await submit({ phone: phone(), source: "configurator", design_doc: doc("riad"), design_token: token })).id);
      expect(late.design_id).not.toBe(d!.id);
    });

    test("without a design, or with something that is not one, the request still arrives and saves none", async () => {
      for (const design_doc of [undefined, null, "x", { v: 1, items: [] }]) {
        expect(await of((await submit({ phone: phone(), source: "configurator", design_doc })).id)).toEqual({ design_id: null, design_version: null });
      }
    });

    test("erasing the design leaves the request", async () => {
      const { id } = await submit({ phone: phone(), source: "configurator", design_doc: doc() });
      const { design_id } = await of(id);
      expect((await service().from("designs").delete().eq("id", design_id)).error).toBeNull();
      expect(await of(id)).toEqual({ design_id: null, design_version: null });
    });
  });

  test("visitors and the team cannot call it or write requests directly", async () => {
    const p = { p: { source: "contact", name: "X", phone: phone() } };
    expect((await anon().rpc("submit_request", p)).error?.code).toBe("42501");
    expect((await (await signedIn(staff)).rpc("submit_request", p)).error?.code).toBe("42501");
    const { error } = await anon().from("requests").insert({ client_id: crypto.randomUUID(), source: "contact", number: "D-1" });
    expect(error?.code).toBe("42501");
  });
});

describe("the inbox", () => {
  test("visitors read nothing, the team reads requests and clients", async () => {
    const r = await submit({ phone: phone() });
    for (const t of ["requests", "clients", "request_events", "request_list"]) {
      const { data, error } = await anon().from(t).select("*").limit(1);
      expect(error?.code ?? (data?.length === 0 ? "empty" : "rows")).not.toBe("rows");
    }
    const s = await signedIn(staff);
    const { data } = await s.from("request_list").select("number, client_name").eq("id", r.id).single();
    expect(data).toEqual({ number: r.number, client_name: "Client Test" });
  });

  test("the manager's password alone reads nothing", async () => {
    const r = await submit({ phone: phone() });
    const m = await signedIn(manager, { secondStep: false });
    const { data } = await m.from("requests").select("id").eq("id", r.id);
    expect(data).toEqual([]);
    const m2 = await signedIn(manager);
    expect((await m2.from("requests").select("id").eq("id", r.id)).data).toHaveLength(1);
  });

  test("the first reply answers the request: status waiting, time kept, timeline written", async () => {
    const r = await submit({ phone: phone() });
    const s = await signedIn(staff);
    const { error } = await s.from("request_events").insert({ request_id: r.id, kind: "whatsapp" });
    expect(error).toBeNull();
    const { data: q } = await s.from("requests").select("status, first_reply_at").eq("id", r.id).single();
    expect(q!.status).toBe("waiting");
    expect(q!.first_reply_at).not.toBeNull();
    const { data: ev } = await s.from("request_events").select("kind, actor, meta").eq("request_id", r.id).order("id");
    expect(ev).toEqual([
      { kind: "whatsapp", actor: staff.id, meta: null },
      { kind: "status", actor: staff.id, meta: { from: "new", to: "waiting" } },
    ]);
  });

  test("a note is not a reply", async () => {
    const r = await submit({ phone: phone() });
    const s = await signedIn(staff);
    await s.from("request_events").insert({ request_id: r.id, kind: "note", body: "Rappeler après 18 h" });
    const { data } = await s.from("requests").select("status, first_reply_at").eq("id", r.id).single();
    expect(data).toEqual({ status: "new", first_reply_at: null });
  });

  test("nobody signs a timeline entry in someone else's name, or writes system entries", async () => {
    const r = await submit({ phone: phone() });
    const s = await signedIn(staff);
    expect((await s.from("request_events").insert({ request_id: r.id, kind: "note", body: "x", actor: manager.id })).error?.code).toBe("42501");
    expect((await s.from("request_events").insert({ request_id: r.id, kind: "status", meta: { to: "quoted" } })).error?.code).toBe("42501");
    expect((await s.from("request_events").insert({ request_id: r.id, kind: "call" })).error?.code).toBe("23514");
  });

  test("status and assignment changes are logged with who made them", async () => {
    const r = await submit({ phone: phone() });
    const s = await signedIn(staff);
    await s.from("requests").update({ status: "quoted", assigned_to: staff.id }).eq("id", r.id);
    const { data } = await s.from("request_events").select("kind, actor, meta").eq("request_id", r.id).order("id");
    expect(data).toEqual([
      { kind: "status", actor: staff.id, meta: { from: "new", to: "quoted" } },
      { kind: "assign", actor: staff.id, meta: { from: null, to: staff.id } },
    ]);
  });

  test("the team cannot rewrite a request's content, number or history", async () => {
    const r = await submit({ phone: phone(), message: "Original" });
    const s = await signedIn(staff);
    expect((await s.from("requests").update({ message: "Changed" }).eq("id", r.id)).error?.code).toBe("42501");
    expect((await s.from("requests").update({ number: "D-0000-0001" }).eq("id", r.id)).error?.code).toBe("42501");
    expect((await s.from("requests").delete().eq("id", r.id)).error?.code).toBe("42501");
    await s.from("request_events").insert({ request_id: r.id, kind: "note", body: "x" });
    expect((await s.from("request_events").update({ body: "y" }).eq("request_id", r.id)).error?.code).toBe("42501");
    expect((await s.from("request_events").delete().eq("request_id", r.id)).error?.code).toBe("42501");
  });

  test("the team edits a client card; version and author follow", async () => {
    const p = phone();
    await submit({ phone: p });
    const s = await signedIn(staff);
    const { data } = await s.from("clients").update({ kind: "pro", notes: "Architecte" }).eq("phone", p).eq("version", 1)
      .select("kind, notes, version, updated_by").single();
    expect(data).toEqual({ kind: "pro", notes: "Architecte", version: 2, updated_by: staff.id });
    expect((await s.from("clients").update({ phone: "+212600000000" }).eq("phone", p)).error?.code).toBe("42501");
  });
});
