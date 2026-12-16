import { type T, frT } from "@/lib/admin/i18n/core";
/** Settings, Facturation: the legal mentions every invoice carries. Same rules as the database. */
export const VAT_RATES = [2000, 1400, 1000, 700, 0] as const;

export type BillingValues = {
  legal_name: string; legal_form: string; address: string; ice: string; if_number: string; rc: string; patente: string; vat_bp: string; footer: string;
};
export type BillingRow = {
  legal_name: string | null; legal_form: string | null; address: string | null; ice: string | null; if_number: string | null;
  rc: string | null; patente: string | null; vat_bp: number; footer: string | null;
};

const KEYS = ["legal_name", "legal_form", "address", "ice", "if_number", "rc", "patente", "vat_bp", "footer"] as const;
export const billingValues = (f: FormData): BillingValues =>
  Object.fromEntries(KEYS.map((k) => [k, String(f.get(k) ?? "")])) as BillingValues;

export const rowValues = (r: BillingRow): BillingValues => ({
  legal_name: r.legal_name ?? "", legal_form: r.legal_form ?? "", address: r.address ?? "", ice: r.ice ?? "",
  if_number: r.if_number ?? "", rc: r.rc ?? "", patente: r.patente ?? "", vat_bp: String(r.vat_bp), footer: r.footer ?? "",
});

/** what is still missing before an invoice can be issued */
export function missing(r: BillingRow, t: T = frT): string[] {
  const names: [keyof BillingRow, string][] = [["legal_name", t("raison sociale")], ["address", t("adresse du siège")], ["ice", "ICE"], ["if_number", "IF"], ["rc", "RC"], ["patente", t("patente")]];
  return names.filter(([k]) => !r[k]).map(([, n]) => n);
}

// digits only: people paste "001 234 567 000 089"
const digits = (s: string) => s.replace(/[\s.\-]/g, "");
const text = (s: string) => s.trim().replace(/\s+/g, " ");

export function parseBilling(f: FormData, t: T = frT): { ok: true; value: Omit<BillingRow, never> } | { ok: false; errors: Record<string, string> } {
  const v = billingValues(f);
  const errors: Record<string, string> = {};
  const legal_name = text(v.legal_name), legal_form = text(v.legal_form), rc = text(v.rc);
  const address = v.address.trim().replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n"), footer = v.footer.trim();
  const ice = digits(v.ice), if_number = digits(v.if_number), patente = digits(v.patente);
  if (legal_name.length > 160) errors.legal_name = t("{max} caractères au plus.", { max: 160 });
  if (legal_form.length > 160) errors.legal_form = t("{max} caractères au plus.", { max: 160 });
  if (address.length > 300) errors.address = t("{max} caractères au plus.", { max: 300 });
  if (ice && !/^[0-9]{15}$/.test(ice)) errors.ice = t("L'ICE compte 15 chiffres.");
  if (if_number && !/^[0-9]{1,12}$/.test(if_number)) errors.if_number = t("Des chiffres seulement, 12 au plus.");
  if (rc.length > 80) errors.rc = t("{max} caractères au plus.", { max: 80 });
  if (patente && !/^[0-9]{1,12}$/.test(patente)) errors.patente = t("Des chiffres seulement, 12 au plus.");
  if (footer.length > 400) errors.footer = t("{max} caractères au plus.", { max: 400 });
  const vat = Number(v.vat_bp);
  if (!(VAT_RATES as readonly number[]).includes(vat)) errors.vat_bp = t("Choisissez un taux.");
  if (Object.keys(errors).length) return { ok: false, errors };
  const n = (s: string) => s || null;
  return {
    ok: true,
    value: { legal_name: n(legal_name), legal_form: n(legal_form), address: n(address), ice: n(ice), if_number: n(if_number), rc: n(rc), patente: n(patente), vat_bp: vat, footer: n(footer) },
  };
}
