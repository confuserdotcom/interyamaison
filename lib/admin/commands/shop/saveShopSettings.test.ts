import { describe, expect, it } from "vitest";
import { fakeCtx, methods } from "@/tests/commands/fakeCtx";
import { DEFAULT_RATES } from "@/lib/shop/pricing";
import { DEFAULT_SETTINGS } from "@/lib/shop/settings";
import { execute } from "../execute";
import { saveShopSettings } from "./saveShopSettings";

const stored = (data: object = {}, version = 4) => ({ data: { data, version } });
const sentData = (f: ReturnType<typeof fakeCtx>) => (f.queries[1].calls[0][1][0] as { data: Record<string, unknown> }).data;

describe("shop.save_settings", () => {
  it("changes only what is sent, keeps the rest and the published rates, at the version read", async () => {
    const rates = { ...DEFAULT_RATES, neon: { ...DEFAULT_RATES.neon, base: 999 } };
    const f = fakeCtx({ answers: [stored({ rates, fragileExtra: 80 }), { data: [{ version: 5 }] }] });
    expect(await execute(saveShopSettings, { depositPct: 0.4 }, f.ctx)).toEqual({ ok: true, value: { version: 5 } });
    const data = sentData(f);
    expect(data.depositPct).toBe(0.4);
    expect(data.fragileExtra).toBe(80);
    expect(data.rates).toEqual(rates);
    expect(data.zones).toEqual(DEFAULT_SETTINGS.zones);
    expect(methods(f.queries[1])).toEqual(["update", "eq", "eq", "select"]);
    expect(f.queries[1].calls[2]).toEqual(["eq", ["version", 4]]);
    expect(f.refreshed).toEqual(["tag:shop"]);
  });

  it("leaves the rates out when none were ever published, so no history row is made", async () => {
    const f = fakeCtx({ answers: [stored(), { data: [{ version: 5 }] }] });
    await execute(saveShopSettings, { fragileExtra: 100 }, f.ctx);
    expect(sentData(f)).not.toHaveProperty("rates");
  });

  it("stores the choices switched off, cleaned, and keeps one in each group", async () => {
    const f = fakeCtx({ answers: [stored(), { data: [{ version: 5 }] }] });
    await execute(saveShopSettings, { off: { shape: ["sun", "sun", "nope"], frame: [], glass: [], led: [] } }, f.ctx);
    expect((sentData(f).off as { shape: string[] }).shape).toEqual(["sun"]);
    // a group not sent keeps what is stored: the 3D studio's switches do not touch the wood section's
    const g = fakeCtx({ answers: [stored({ off: { wallWork: ["cuisine"] } }), { data: [{ version: 5 }] }] });
    await execute(saveShopSettings, { off: { frame: ["oak"] } }, g.ctx);
    expect(sentData(g).off).toMatchObject({ frame: ["oak"], wallWork: ["cuisine"] });
    const all = await execute(saveShopSettings, { off: { shape: [], frame: [], glass: ["clear", "bronze", "smoked"], led: [] } }, fakeCtx().ctx);
    expect(all).toEqual({ ok: false, invalid: "Configurateur : gardez au moins un choix dans chaque groupe." });
  });

  it("stamps the next free slot with the time it is saved, clears it, and keeps it when the rest is saved", async () => {
    const f = fakeCtx({ answers: [stored(), { data: [{ version: 5 }] }] });
    const before = Date.now();
    await execute(saveShopSettings, { slot: { week: "2099-01-14" } }, f.ctx);
    const slot = sentData(f).slot as { week: string; setAt: string };
    expect(slot.week).toBe("2099-01-14");
    expect(Date.parse(slot.setAt)).toBeGreaterThanOrEqual(before);

    const cleared = fakeCtx({ answers: [stored({ slot }), { data: [{ version: 6 }] }] });
    await execute(saveShopSettings, { slot: { week: "" } }, cleared.ctx);
    expect(sentData(cleared).slot).toEqual({ week: "", setAt: "" });

    const kept = fakeCtx({ answers: [stored({ slot }), { data: [{ version: 6 }] }] });
    await execute(saveShopSettings, { depositPct: 0.3 }, kept.ctx);
    expect(sentData(kept).slot).toEqual(slot);
  });

  it.each([
    [{ slot: { week: "2026-02-30" } }, "Prochain créneau : la date n’est pas lisible."],
    [{ slot: { week: "2020-01-06" } }, "Prochain créneau : cette semaine est déjà passée."],
    [{ fragileExtra: -1 },"Le supplément fragile est un nombre positif ou zéro."],
    [{ large: { over: 150, pct: 0.05, overMore: 100, pctMore: 0.1 } }, "Grandes pièces : la deuxième taille doit être plus grande que la première."],
    [{ large: { over: 100, pct: 2, overMore: 150, pctMore: 0.1 } }, "Grandes pièces : le supplément est un pourcentage entre 0 et 100."],
    [{ depositPct: 1.5 }, "L’acompte est un pourcentage entre 0 et 100."],
  ])("refuses %j before reading anything", async (sent, message) => {
    const f = fakeCtx();
    expect(await execute(saveShopSettings, sent, f.ctx)).toEqual({ ok: false, invalid: message });
    expect(f.queries).toHaveLength(0);
  });

  it("refuses two zones with one code, and a delay that ends before it starts", async () => {
    const z = DEFAULT_SETTINGS.zones[0];
    expect(await execute(saveShopSettings, { zones: [z, z] }, fakeCtx().ctx)).toEqual({ ok: false, invalid: "Deux zones ont le même code." });
    expect(await execute(saveShopSettings, { zones: [{ ...z, days: [3, 1] }] }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("délai maximum") });
  });

  it("checks the PayPal link and keeps one way to pay, on the settings as they would be saved", async () => {
    expect(await execute(saveShopSettings, { paypal: { link: "https://evil.example/pay", eurRate: 10.9 } }, fakeCtx({ answers: [stored()] }).ctx))
      .toEqual({ ok: false, invalid: "Le lien PayPal doit commencer par https://paypal.me/" });
    const none = Object.fromEntries(Object.keys(DEFAULT_SETTINGS.payments).map((k) => [k, false]));
    expect(await execute(saveShopSettings, { payments: none as never }, fakeCtx({ answers: [stored()] }).ctx))
      .toEqual({ ok: false, invalid: "Gardez au moins un moyen de paiement." });
  });

  it("saves nothing when the settings changed since they were read (a price published in between)", async () => {
    const f = fakeCtx({ answers: [stored(), { data: [] }] });
    expect(await execute(saveShopSettings, { depositPct: 0.3 }, f.ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("viennent de changer") });
    expect(f.refreshed).toEqual([]);
  });

  it("is the catalogue's, and says when the database fails", async () => {
    expect(await execute(saveShopSettings, {}, fakeCtx({ role: "staff" }).ctx)).toEqual({ ok: false, refused: "denied" });
    expect(await execute(saveShopSettings, {}, fakeCtx({ answers: [stored(), { error: { message: "boom" } }] }).ctx)).toEqual({ ok: false, failed: "Enregistrement impossible. Réessayez." });
  });
});
