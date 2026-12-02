/** after-sales: what can go wrong after a delivery, and where each case stands */
export const CASE_KIND = { glass: "Verre (casse, rayure, tache)", led: "Éclairage LED", install: "Pose / fixation", other: "Autre" } as const;
export type CaseKind = keyof typeof CASE_KIND;
export const isCaseKind = (x: unknown): x is CaseKind => typeof x === "string" && Object.hasOwn(CASE_KIND, x);

export const CASE_STATUS = { open: "À traiter", in_progress: "En cours", resolved: "Réglé" } as const;
export type CaseStatus = keyof typeof CASE_STATUS;
export const isCaseStatus = (x: unknown): x is CaseStatus => typeof x === "string" && Object.hasOwn(CASE_STATUS, x);
export const casePill = (s: CaseStatus) => `pill ${s === "open" ? "pill-bad" : s === "in_progress" ? "pill-brass" : "pill-ok"}`;

/** months of warranty from the first delivery; the database uses the same figure */
export const WARRANTY_MONTHS = 24;

/** the warranty's last day for a delivery day (YYYY-MM-DD), the same way Postgres adds months */
export function warrantyEnd(deliveredOn: string, months = WARRANTY_MONTHS): string {
  const [y, m, d] = deliveredOn.split("-").map(Number);
  const total = m - 1 + months;
  const ty = y + Math.floor(total / 12), tm = total % 12;
  // the 31st of a short month clamps to its last day, as in Postgres
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** still covered on this day (both YYYY-MM-DD, compared as text) */
export const covered = (until: string, today: string) => today <= until;
