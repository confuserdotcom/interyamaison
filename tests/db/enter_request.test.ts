// CON-313 (ADR 0028): the team writes down a request for a client who phones or walks in.
import { beforeAll, describe, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: SupabaseClient, artisan: TestUser, staffUser: TestUser;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const enter = async (c: SupabaseClient, p: Record<string, unknown>) => {
  const { data, error } = await c.rpc("enter_request", { p: { source: "phone", name: "Client Comptoir", message: "Un miroir rond", ...p } });
  if (error) throw error;
  return data![0] as { number: string; client_new: boolean; duplicate_of: string | null };
};

beforeAll(async () => {
  staffUser = await makeUser("staff", "Staff Comptoir");
  artisan = await makeUser("artisan", "Artisan Comptoir");
  staff = await signedIn(staffUser);
});

describe("a request the team writes down", () => {
  test("makes a new client, and a new request on its channel, as the team member who wrote it", async () => {
    const p = phone();
    const r = await enter(staff, { phone: p, source: "showroom", city: "Oujda", topic: "Miroir rond" });
    expect(r.client_new).toBe(true);
    const { data } = await service().from("requests").select("source, status, topic, message, city, reply_by, updated_by, clients(name, phone, city)").eq("number", r.number).single();
    expect(data).toMatchObject({
      source: "showroom", status: "new", topic: "Miroir rond", message: "Un miroir rond", city: "Oujda", reply_by: "phone", updated_by: staffUser.id,
      clients: { name: "Client Comptoir", phone: p, city: "Oujda" },
    });
  });

  test("finds the client by phone, keeps the card's name, fills only what it is missing", async () => {
    const p = phone();
    await service().rpc("submit_request", { p: { source: "contact", name: "Nom du site", phone: p, message: "Bonjour", lang: "fr" } });
    const r = await enter(staff, { phone: p, name: "Autre nom", email: "Client@Example.com", city: "Berkane" });
    expect(r.client_new).toBe(false);
    // within 7 days of the site's request: flagged, as the site flags its own
    expect(r.duplicate_of).toMatch(/^D-\d{4}-\d{4}$/);
    const { data } = await service().from("clients").select("name, email, city").eq("phone", p).single();
    expect(data).toEqual({ name: "Nom du site", email: "client@example.com", city: "Berkane" });
  });

  test("a WhatsApp request is answered on WhatsApp", async () => {
    const r = await enter(staff, { phone: phone(), source: "whatsapp" });
    const { data } = await service().from("requests").select("source, reply_by").eq("number", r.number).single();
    expect(data).toEqual({ source: "whatsapp", reply_by: "whatsapp" });
  });

  test("a blocked client gets no request", async () => {
    const p = phone();
    await enter(staff, { phone: p });
    await service().from("clients").update({ blocked: true }).eq("phone", p);
    await expect(enter(staff, { phone: p })).rejects.toMatchObject({ message: "blocked" });
  });

  test("a phone number is required and must be E.164; the channel must be one of four", async () => {
    await expect(enter(staff, { phone: "" })).rejects.toMatchObject({ message: "phone" });
    await expect(enter(staff, { phone: "0612345678" })).rejects.toMatchObject({ message: "phone" });
    await expect(enter(staff, { phone: phone(), source: "configurator" })).rejects.toMatchObject({ message: "channel" });
  });

  test("only the team with sales.write may enter one", async () => {
    await expect(enter(await signedIn(artisan), { phone: phone() })).rejects.toMatchObject({ code: "42501" });
    const { error } = await anon().rpc("enter_request", { p: { source: "phone", name: "X", phone: phone() } });
    expect(error).not.toBeNull();
  });
});
