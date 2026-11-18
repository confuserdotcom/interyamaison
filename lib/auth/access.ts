export type Role = "manager" | "staff";
export type Gate = "ok" | "login" | "denied" | "mfa" | "mfa-setup";

/** Who may pass. Managers must have finished their two-step login (aal2). */
export function gate(person: { role: Role } | null, need: "staff" | "manager", aal?: { current: string | null; next: string | null }): Gate {
  if (!person) return "login";
  if (need === "staff") return "ok";
  if (person.role !== "manager") return "denied";
  if (aal?.current === "aal2") return "ok";
  return aal?.next === "aal2" ? "mfa" : "mfa-setup";
}

/** where to go after an email link: only an /admin page on this site, never elsewhere */
export function safeNext(raw: string | null): string {
  if (!raw || !/^\/admin(\/[\w-]+)*\/?$/.test(raw)) return "/admin";
  return raw;
}
