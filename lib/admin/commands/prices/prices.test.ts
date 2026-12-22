import { describe, expect, it } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { DEFAULT_RATES, type Rates } from "@/lib/shop/pricing";
import { priceExamples } from "@/lib/shop/rateExamples";
import { screenMessage } from "../screen";
import { execute } from "../execute";
import { previewPrices } from "./previewPrices";
import { publishPrices } from "./publishPrices";
import { restorePrices } from "./restorePrices";

const SET = "22222222-2222-4222-8222-222222222222";
const clear = DEFAULT_RATES.mirror.glassM2.clear;
/** the settings row as the database answers it: nothing stored, so the site uses the defaults */
const live = (version = 7) => ({ data: { data: {}, version } });
const raise = { changes: [{ path: "mirror.glassM2.clear", to: clear + 100 }, { path: "neon.base", to: DEFAULT_RATES.neon.base + 50 }] };

describe("prices.preview", () => {
  it("prices the examples with the draft written over the live rates, and lists what changes", async () => {
    const f = fakeCtx({ answers: [live()] });
    const o = await execute(previewPrices, raise, f.ctx);
    if (!o.ok) throw new Error(JSON.stringify(o));
    expect(o.value.version).toBe(7);
    expect(o.value.changes).toEqual([
      { path: "mirror.glassM2.clear", from: clear, to: clear + 100 },
      { path: "neon.base", from: DEFAULT_RATES.neon.base, to: DEFAULT_RATES.neon.base + 50 },
    ]);
    expect(o.value.examples.some((e) => e.family === "mirror" && e.after > e.before)).toBe(true);
    expect(f.refreshed).toEqual([]);
  });

  it("takes a whole set of rates, as the price editor sends it", async () => {
    const rates = structuredClone(DEFAULT_RATES) as Rates;
    rates.art.min += 10;
    const o = await execute(previewPrices, { rates }, fakeCtx({ answers: [live()] }).ctx);
    expect(o.ok && o.value.changes).toEqual([{ path: "art.min", from: DEFAULT_RATES.art.min, to: DEFAULT_RATES.art.min + 10 }]);
  });

  it("names the wrong rate, in words the screen translates before filling", async () => {
    const rates = structuredClone(DEFAULT_RATES) as unknown as Record<string, Record<string, unknown>>;
    rates.neon.base = "beaucoup";
    const o = await execute(previewPrices, { rates }, fakeCtx({ answers: [live()] }).ctx);
    expect(o).toEqual({ ok: false, invalid: "Le tarif « {field} » n'est pas valide. Rien n'a été enregistré.", vars: { field: "neon.base" } });
    if (!o.ok) expect(screenMessage(o)).toBe("Le tarif « neon.base » n'est pas valide. Rien n'a été enregistré.");
  });

  it("refuses a rate that does not exist, or a negative one, before reading anything", async () => {
    const f = fakeCtx();
    expect(await execute(previewPrices, { changes: [{ path: "mirror.gold", to: 1 }] }, f.ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
    expect(await execute(previewPrices, { changes: [{ path: "neon.base", to: -1 }] }, f.ctx)).toMatchObject({ ok: false, malformed: expect.any(Array) });
    expect(f.queries).toHaveLength(0);
  });

  it("is refused to a role without the catalogue, and to a manager without the second step", async () => {
    expect(await execute(previewPrices, raise, fakeCtx({ role: "staff" }).ctx)).toEqual({ ok: false, refused: "denied" });
    expect(await execute(previewPrices, raise, fakeCtx({ role: "manager", aal2: false }).ctx)).toEqual({ ok: false, refused: "mfa" });
  });
});

describe("prices.publish", () => {
  it("publishes exactly the rates the preview priced, against the version the page was opened on", async () => {
    const shown = await execute(previewPrices, raise, fakeCtx({ answers: [live()] }).ctx);
    const f = fakeCtx({ answers: [live(), { data: 8 }] });
    expect(await execute(publishPrices, { ...raise, expectedVersion: 7, note: "  hausse verre  " }, f.ctx)).toEqual({ ok: true, value: { version: 8 } });
    const [, call] = f.queries[1].calls.find(([m]) => m === "rpc")!;
    const args = call[0] as { p_rates: Rates; p_expected_version: number; p_note: string };
    expect(args.p_expected_version).toBe(7);
    expect(args.p_note).toBe("hausse verre");
    // the same numbers: priceFor on what is sent gives what the preview showed
    expect(shown.ok && shown.value.examples).toEqual(priceExamples(DEFAULT_RATES, args.p_rates));
    expect(f.refreshed).toEqual(["tag:shop", "path:/admin/boutique/prix"]);
  });

  it("says when nothing would change, and sends nothing", async () => {
    const f = fakeCtx({ answers: [live()] });
    expect(await execute(publishPrices, { changes: [{ path: "neon.base", to: DEFAULT_RATES.neon.base }], expectedVersion: 7 }, f.ctx)).toEqual({ ok: false, invalid: "Aucun prix ne change." });
    expect(f.queries).toHaveLength(1);
  });

  it("refuses a stale page rather than overwriting prices published in between", async () => {
    const f = fakeCtx({ answers: [live(), { error: { message: "changed", code: "40001" } }] });
    expect(await execute(publishPrices, { ...raise, expectedVersion: 6 }, f.ctx)).toMatchObject({ ok: false, conflict: expect.stringContaining("ont changé depuis l'ouverture") });
    expect(f.refreshed).toEqual([]);
  });

  it("passes on the database's own refusal, and a failure", async () => {
    expect(await execute(publishPrices, { ...raise, expectedVersion: 7 }, fakeCtx({ answers: [live(), { error: { message: "no", code: "42501" } }] }).ctx))
      .toMatchObject({ ok: false, invalid: expect.stringContaining("double vérification") });
    expect(await execute(publishPrices, { ...raise, expectedVersion: 7 }, fakeCtx({ answers: [live(), { error: { message: "boom" } }] }).ctx))
      .toEqual({ ok: false, failed: "Les prix n'ont pas été mis en ligne. Réessayez." });
  });

  it("needs a whole version number", async () => {
    expect(await execute(publishPrices, { ...raise, expectedVersion: 1.5 }, fakeCtx().ctx)).toMatchObject({ ok: false, malformed: ["expectedVersion: invalid_type"] });
  });
});

describe("prices.restore", () => {
  it("puts an old set back as a new one, naming where it came from", async () => {
    const old = structuredClone(DEFAULT_RATES) as Rates;
    old.wood.min += 20;
    const f = fakeCtx({ answers: [{ data: { rates: old } }, live(), { data: 9 }] });
    expect(await execute(restorePrices, { setId: SET, expectedVersion: 7 }, f.ctx)).toEqual({ ok: true, value: { version: 9 } });
    const [, call] = f.queries[2].calls.find(([m]) => m === "rpc")!;
    expect(call[0]).toMatchObject({ p_restored_from: SET, p_expected_version: 7, p_note: "Retour à un ancien jeu de prix" });
  });

  it("says an unknown set is unknown, and a set already live is already live", async () => {
    expect(await execute(restorePrices, { setId: SET, expectedVersion: 7 }, fakeCtx({ answers: [{ data: null }] }).ctx)).toEqual({ ok: false, invalid: "Jeu de prix inconnu." });
    expect(await execute(restorePrices, { setId: SET, expectedVersion: 7 }, fakeCtx({ answers: [{ data: { rates: DEFAULT_RATES } }, live()] }).ctx))
      .toEqual({ ok: false, invalid: "Ces prix sont déjà ceux en ligne." });
  });

  it("never sends a made-up id to the database", async () => {
    const f = fakeCtx();
    expect(await execute(restorePrices, { setId: "x'; drop", expectedVersion: 7 }, f.ctx)).toMatchObject({ ok: false, malformed: ["setId: invalid_format"] });
    expect(f.queries).toHaveLength(0);
  });
});
