import { describe, expect, test } from "vitest";
import { missing, parseBilling } from "./settingsForm";

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ vat_bp: "2000", ...o })) f.set(k, v);
  return f;
};

describe("parseBilling", () => {
  test("cleans what people paste; empty becomes null", () => {
    const r = parseBilling(form({ legal_name: "  Interya   Maison SARL ", ice: "001 234 567 000 089", if_number: "1234-5678", patente: "45.678.901", address: "Bd X\n\n\nOujda" }));
    expect(r).toEqual({ ok: true, value: { legal_name: "Interya Maison SARL", legal_form: null, address: "Bd X\nOujda", ice: "001234567000089",
      if_number: "12345678", rc: null, patente: "45678901", vat_bp: 2000, footer: null } });
  });

  test("refuses a short ICE, letters in IF, an unknown rate", () => {
    const r = parseBilling(form({ ice: "12345", if_number: "12A", vat_bp: "1500" }));
    expect(r).toEqual({ ok: false, errors: { ice: "L'ICE compte 15 chiffres.", if_number: "Des chiffres seulement, 12 au plus.", vat_bp: "Choisissez un taux." } });
  });
});

test("missing lists what blocks invoicing", () => {
  expect(missing({ legal_name: "X", legal_form: null, address: null, ice: null, if_number: "1", rc: "2", patente: null, vat_bp: 2000, footer: null }))
    .toEqual(["adresse du siège", "ICE", "patente"]);
});
