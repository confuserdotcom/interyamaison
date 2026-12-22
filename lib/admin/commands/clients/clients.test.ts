import { describe, expect, it } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { execute } from "../execute";
import { saveClient, setClientBlocked } from "./clients";

const ID = "44444444-4444-4444-8444-444444444444";
const card = { id: ID, version: 2, name: " Salma ", email: "Salma@Example.com", city: "", kind: "private" as const, lang: "fr" as const, notes: "" };

describe("clients.save", () => {
  it("saves the card at the version read, trimmed, and gives the next version", async () => {
    const f = fakeCtx({ answers: [{ data: { phone: "+212600000000", email: null } }, { data: { version: 3 } }] });
    expect(await execute(saveClient, card, f.ctx)).toEqual({ ok: true, value: { version: 3 } });
    expect(f.queries[1].calls).toEqual(expect.arrayContaining([
      ["update", [expect.objectContaining({ name: "Salma", email: "salma@example.com", city: null, notes: null })]],
      ["eq", ["version", 2]],
    ]));
  });

  it("names the fields to correct", async () => {
    expect(await execute(saveClient, { ...card, name: " ", email: "salma@" }, fakeCtx().ctx)).toEqual({ ok: false, invalid: "Corrigez les champs en rouge.", fields: { name: "Indiquez un nom.", email: "Cette adresse ne semble pas complète." } });
  });

  it("keeps a way to reach the client", async () => {
    const f = fakeCtx({ answers: [{ data: { phone: null, email: "salma@example.com" } }] });
    expect(await execute(saveClient, { ...card, email: "" }, f.ctx)).toMatchObject({ ok: false, fields: { email: expect.stringContaining("pas de téléphone") } });
  });

  it("is a conflict naming who saved in between", async () => {
    const f = fakeCtx({ answers: [{ data: { phone: "+212600000000" } }, { data: null }, { data: { updated_by: ID } }, { data: { full_name: "Yasmine" } }] });
    expect(await execute(saveClient, card, f.ctx)).toMatchObject({ ok: false, vars: { who: "Yasmine" } });
  });
});

describe("clients.set_blocked", () => {
  it("blocks a client, and says so when nothing changed", async () => {
    expect(await execute(setClientBlocked, { id: ID, blocked: true }, fakeCtx({ answers: [{ data: [{ id: ID }] }] }).ctx)).toEqual({ ok: true, value: { id: ID, blocked: true } });
    expect(await execute(setClientBlocked, { id: ID, blocked: true }, fakeCtx({ answers: [{ data: [] }] }).ctx)).toMatchObject({ ok: false, failed: expect.any(String) });
  });
});
