import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => { if (r.error) throw r.error; return r.data as NonNullable<T>; };
const digits = () => `2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const inbound = (from: string, text: string, id = `wamid.${Math.random().toString(36).slice(2)}`, at = new Date().toISOString()) =>
  service().rpc("whatsapp_inbound", { p_msg: { id, from, name: "Sara L.", text, at } });
type In = { duplicate: boolean; request_id?: string; number?: string; created?: boolean; named?: boolean; lang?: string; has_email?: boolean };

let staff: TestUser;
let saved: boolean | null = null;
beforeAll(async () => {
  staff = await makeUser("staff", "Vendeuse WhatsApp");
  saved = ok(await service().from("automations").select("enabled").eq("id", "wa_templates").single()).enabled;
});
afterAll(async () => { if (saved !== null) await service().from("automations").update({ enabled: saved }).eq("id", "wa_templates"); });

describe("whatsapp", () => {
  test("a message naming the client's own request goes into its history and opens the window", async () => {
    const from = digits();
    const r = (ok(await service().rpc("submit_request", { p: { name: "Sara Lamrani", phone: `+${from}`, lang: "en", source: "contact", message: "Bonjour", email: "s@example.com" } })) as { id: string; number: string }[])[0];
    const id = `wamid.${Math.random().toString(36).slice(2)}`;
    const got = ok(await inbound(from, `Hello! My request ${r.number}`, id)) as In;
    expect(got).toMatchObject({ duplicate: false, request_id: r.id, number: r.number, created: false, named: true, lang: "en", has_email: true });
    // Meta sends the same message twice: stored once
    expect(ok(await inbound(from, `Hello! My request ${r.number}`, id))).toEqual({ duplicate: true });
    const ev = ok(await service().from("request_events").select("kind, body, meta").eq("request_id", r.id).eq("kind", "whatsapp_in"));
    expect(ev).toEqual([{ kind: "whatsapp_in", body: `Hello! My request ${r.number}`, meta: { wamid: id, name: "Sara L." } }]);
    // the client writing is not the atelier answering: the request is still waiting for a first reply
    expect(ok(await service().from("requests").select("status, first_reply_at").eq("id", r.id).single())).toEqual({ status: "new", first_reply_at: null });
    const until = ok(await service().rpc("whatsapp_window", { p_phone: `+${from}`, p_now: new Date().toISOString() })) as string;
    expect(new Date(until).getTime()).toBeGreaterThan(Date.now() + 23 * 3_600_000);
    // 25 hours later the window is closed
    expect((await service().rpc("whatsapp_window", { p_phone: `+${from}`, p_now: new Date(Date.now() + 25 * 3_600_000).toISOString() })).data).toBeNull();
  });

  test("a number naming someone else's request is not tied to it", async () => {
    const owner = digits(), stranger = digits();
    const r = (ok(await service().rpc("submit_request", { p: { name: "Karim", phone: `+${owner}`, lang: "fr", source: "contact", message: "x" } })) as { id: string; number: string }[])[0];
    const got = ok(await inbound(stranger, `Ma demande ${r.number}`)) as In;
    expect(got.named).toBe(false);
    expect(got.request_id).not.toBe(r.id);
    expect(got.created).toBe(true);
  });

  test("an unknown number becomes a new WhatsApp request; a known one joins its latest open request", async () => {
    const from = digits();
    const first = ok(await inbound(from, "Bonjour, vous faites des miroirs ronds ?")) as In;
    expect(first).toMatchObject({ created: true, named: false });
    const q = ok(await service().from("requests").select("source, status, message, clients(phone, name)").eq("id", first.request_id!).single());
    expect(q).toMatchObject({ source: "whatsapp", status: "new", message: "Bonjour, vous faites des miroirs ronds ?", clients: { phone: `+${from}`, name: "Sara L." } });
    const second = ok(await inbound(from, "Et en 80 cm ?")) as In;
    expect(second).toMatchObject({ created: false, request_id: first.request_id });
  });

  test("the team reads contacts; the browser cannot call the functions; templates are off by default", async () => {
    const s = await signedIn(staff);
    expect((await s.from("whatsapp_contacts").select("phone").limit(1)).error).toBeNull();
    expect((await anon().from("whatsapp_contacts").select("phone")).error).toBeTruthy();
    expect((await s.rpc("whatsapp_inbound", { p_msg: { id: "x", from: "1", text: "x", at: new Date().toISOString() } })).error).toBeTruthy();
    expect((await anon().rpc("whatsapp_window", { p_phone: "+1", p_now: new Date().toISOString() })).error).toBeTruthy();
    const t = ok(await service().from("automations").select("enabled, wait").eq("id", "wa_templates").single());
    expect(t).toEqual({ enabled: false, wait: 0 });
  });
});
