import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

let staff: TestUser;
let other: TestUser;
let s: SupabaseClient;

const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const ok = <T>(r: { data: T; error: unknown }): NonNullable<T> => {
  if (r.error) throw r.error;
  return r.data as NonNullable<T>;
};
/** a request from the contact form; returns its id and its client's */
async function request() {
  const { data, error } = await service().rpc("submit_request", { p: { source: "contact", name: "Salma Berrada", phone: phone(), lang: "fr" } });
  if (error) throw error;
  const id = (data![0] as { id: string }).id;
  const r = ok(await s.from("requests").select("id, client_id").eq("id", id).single());
  return r;
}
/** an instant some hours from now, on a whole minute */
const at = (hours: number) => new Date(Math.floor((Date.now() + hours * 3600_000) / 60_000) * 60_000).toISOString();
const book = (p: Record<string, unknown>) => s.rpc("save_appointment", { p_id: null, p_version: 0, p });
const version = async (id: string) => ok(await s.from("appointments").select("version").eq("id", id).single()).version as number;
const step = async (id: string, to: string, p: Record<string, unknown> = {}) =>
  s.rpc("appointment_step", { p_id: id, p_version: await version(id), p_to: to, p });
const visits = async (requestId: string) =>
  ok(await s.from("request_events").select("meta").eq("request_id", requestId).eq("kind", "visit").order("at").order("id"))
    .map((e) => (e.meta as { action: string }).action);

beforeAll(async () => {
  staff = await makeUser("staff", "Métreur Atelier");
  other = await makeUser("staff", "Vendeuse Showroom");
  s = await signedIn(staff);
});

describe("visits and appointments", () => {
  test("a measure visit: booked, moved, done with sizes; the request's timeline follows", async () => {
    const r = await request();
    const id = ok(await book({ kind: "measure", request_id: r.id, starts_at: at(2), address: "Rue 8, Al Qods", city: "Oujda", staff_id: staff.id, note: "Sonner au 2e" })) as string;
    const a = ok(await s.from("appointments").select("*").eq("id", id).single());
    // the client comes from the request; a visit lasts an hour unless told otherwise
    expect(a).toMatchObject({ kind: "measure", status: "planned", client_id: r.client_id, request_id: r.id, minutes: 60, staff_id: staff.id, address: "Rue 8, Al Qods" });

    // a new time is logged; a new note alone isn't
    ok(await s.rpc("save_appointment", { p_id: id, p_version: a.version, p: { starts_at: at(3), address: "Rue 8, Al Qods", staff_id: staff.id, note: "Code 1234" } }));
    ok(await s.rpc("save_appointment", { p_id: id, p_version: await version(id), p: { starts_at: at(3), address: "Rue 8, Al Qods", staff_id: staff.id, note: "Code 4321" } }));
    expect(await visits(r.id)).toEqual(["planned", "moved"]);
    // an old version is refused
    expect((await s.rpc("save_appointment", { p_id: id, p_version: a.version, p: { starts_at: at(3), address: "x" } })).error).toMatchObject({ message: "stale" });

    // sizes are checked: label, and 5 cm to 6 m on each side
    expect((await step(id, "done", { measures: [{ label: "Entrée", w_mm: 20, h_mm: 1200 }] })).error).toMatchObject({ message: "bad_measures" });
    expect((await step(id, "done", { measures: [{ label: "", w_mm: 800, h_mm: 1200 }] })).error).toMatchObject({ message: "bad_measures" });
    expect((await step(id, "done", { measures: [{ label: "Entrée", w_mm: "huit", h_mm: 1200 }] })).error).toMatchObject({ message: "bad_measures" });
    const done = ok(await step(id, "done", { report: "Mur en placo, prévoir chevilles", measures: [{ label: "Entrée", w_mm: 800, h_mm: 1200, note: "prise à gauche" }, { label: "Salle de bain", w_mm: 600, h_mm: 900 }] }));
    expect(done).toMatchObject({ from: "planned", to: "done", request: r.id });
    const d = ok(await s.from("appointments").select("status, report, measures, done_at").eq("id", id).single());
    expect(d.measures).toEqual([{ label: "Entrée", w_mm: 800, h_mm: 1200, note: "prise à gauche" }, { label: "Salle de bain", w_mm: 600, h_mm: 900, note: null }]);
    expect(d.done_at).not.toBeNull();
    // a done visit can be completed later, without a second timeline entry
    ok(await step(id, "done", { report: "Mur en placo", measures: [{ label: "Entrée", w_mm: 810, h_mm: 1200 }] }));
    expect(ok(await s.from("appointments").select("measures, done_at").eq("id", id).single())).toMatchObject({ measures: [{ w_mm: 810 }], done_at: d.done_at });
    expect(await visits(r.id)).toEqual(["planned", "moved", "done"]);
    // but it can't go back, be cancelled or be rebooked
    expect((await step(id, "cancelled")).error).toMatchObject({ message: "bad_move" });
    expect((await s.rpc("save_appointment", { p_id: id, p_version: await version(id), p: { starts_at: at(5), address: "x" } })).error).toMatchObject({ message: "appointment_closed" });
  });

  test("the rules of booking", async () => {
    const r = await request();
    // a measure visit needs a request and an address
    expect((await book({ kind: "measure", client_id: r.client_id, starts_at: at(2), address: "Rue 1" })).error).toMatchObject({ message: "no_request" });
    expect((await book({ kind: "measure", request_id: r.id, starts_at: at(2), address: "  " })).error).toMatchObject({ message: "no_address" });
    expect((await book({ kind: "visit", request_id: r.id, starts_at: at(2) })).error).toMatchObject({ message: "bad_appointment" });
    expect((await book({ kind: "showroom", request_id: r.id, starts_at: "demain" })).error).toMatchObject({ message: "bad_appointment" });
    expect((await book({ kind: "showroom", request_id: r.id, starts_at: at(24 * 400) })).error).toMatchObject({ message: "bad_date" });
    expect((await book({ kind: "showroom", request_id: r.id, starts_at: at(2), minutes: 5 })).error).toMatchObject({ message: "bad_appointment" });

    // a showroom appointment straight from the client's card, half an hour by default
    const sh = ok(await book({ kind: "showroom", client_id: r.client_id, starts_at: at(4), staff_id: other.id })) as string;
    expect(ok(await s.from("appointments").select("minutes, request_id, address").eq("id", sh).single())).toEqual({ minutes: 30, request_id: null, address: null });

    // the same person can't be booked twice at once; someone else can
    const v = ok(await book({ kind: "measure", request_id: r.id, starts_at: at(48), address: "Rue 2", staff_id: staff.id, minutes: 90 })) as string;
    const clash = await book({ kind: "showroom", request_id: r.id, starts_at: at(49), staff_id: staff.id });
    expect(clash.error).toMatchObject({ message: "staff_busy" });
    expect((clash.error as { details: string }).details).toMatch(/^\d{2}:\d{2}$/);
    ok(await book({ kind: "showroom", request_id: r.id, starts_at: at(49), staff_id: other.id }));
    // once cancelled, the slot is free again
    ok(await step(v, "cancelled"));
    ok(await book({ kind: "showroom", request_id: r.id, starts_at: at(49), staff_id: staff.id }));

    // a visit next week can't be done yet; a closed request takes no new visit
    const later = ok(await book({ kind: "showroom", request_id: r.id, starts_at: at(24 * 7) })) as string;
    expect((await step(later, "done")).error).toMatchObject({ message: "not_yet" });
    expect((await step(later, "missed")).error).toMatchObject({ message: "not_yet" });
    const rv = ok(await s.from("requests").select("version").eq("id", r.id).single());
    ok(await s.from("requests").update({ status: "lost" }).eq("id", r.id).eq("version", rv.version).select());
    expect((await book({ kind: "showroom", request_id: r.id, starts_at: at(3) })).error).toMatchObject({ message: "request_closed" });
  });

  test("the client didn't come; sizes only on a done measure visit", async () => {
    const r = await request();
    const sh = ok(await book({ kind: "showroom", request_id: r.id, starts_at: at(-1) })) as string;
    expect(ok(await step(sh, "missed", { report: "Pas de réponse au téléphone", measures: [{ label: "x", w_mm: 500, h_mm: 500 }] }))).toMatchObject({ to: "missed" });
    expect(ok(await s.from("appointments").select("status, report, measures").eq("id", sh).single())).toEqual({ status: "missed", report: "Pas de réponse au téléphone", measures: null });
    expect((await step(sh, "planned")).error).toMatchObject({ message: "bad_move" });
    expect(await visits(r.id)).toEqual(["planned", "missed"]);
  });

  test("photos of the wall must be in the visit's folder in storage", async () => {
    const r = await request();
    const id = ok(await book({ kind: "measure", request_id: r.id, starts_at: at(1), address: "Rue 3" })) as string;
    const path = `visits/${id}/${crypto.randomUUID()}.jpg`;
    expect((await s.rpc("add_appointment_photo", { p_appointment: id, p_path: path })).error).toMatchObject({ message: "bad_photo" });
    const jpg = new Uint8Array([0xff, 0xd8, 0xff]);
    expect((await service().storage.from("work").upload(path, jpg, { contentType: "image/jpeg" })).error).toBeNull();
    // another visit's folder is refused even if the file is there
    const other = ok(await book({ kind: "measure", request_id: r.id, starts_at: at(30), address: "Rue 4" })) as string;
    expect((await s.rpc("add_appointment_photo", { p_appointment: other, p_path: path })).error).toMatchObject({ message: "bad_photo" });
    ok(await s.rpc("add_appointment_photo", { p_appointment: id, p_path: path }));
    // twice is once
    ok(await s.rpc("add_appointment_photo", { p_appointment: id, p_path: path }));
    expect(ok(await s.from("appointment_list").select("photos_n, request_number, client_name").eq("id", id).single())).toMatchObject({ photos_n: 1, client_name: "Salma Berrada" });
  });

  test("outsiders see and do nothing", async () => {
    const r = await request();
    const id = ok(await book({ kind: "showroom", request_id: r.id, starts_at: at(5) })) as string;
    const a = anon();
    expect((await a.from("appointments").select("id")).data ?? []).toEqual([]);
    expect((await a.from("appointment_list").select("id")).data ?? []).toEqual([]);
    expect((await a.rpc("save_appointment", { p_id: null, p_version: 0, p: { kind: "showroom", request_id: r.id, starts_at: at(6) } })).error).not.toBeNull();
    expect((await a.rpc("appointment_step", { p_id: id, p_version: 1, p_to: "cancelled", p: {} })).error).not.toBeNull();
    expect((await s.rpc("log_visit", {})).error).not.toBeNull();
    // and nobody writes the table directly
    expect((await s.from("appointments").update({ status: "done" }).eq("id", id).select()).data ?? []).toEqual([]);
  });
});
