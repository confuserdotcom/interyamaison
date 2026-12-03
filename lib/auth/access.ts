import { type Cap, type Role, can, needsMfa } from "@/lib/admin/permissions/matrix";

export type { Cap, Role };
export type Gate = "ok" | "login" | "denied" | "mfa" | "mfa-setup";

/** May this person use this capability now? Money and settings roles must have finished the second step (aal2). */
export function gate(person: { role: Role } | null, cap: Cap, aal?: { current: string | null; next: string | null }): Gate {
  if (!person) return "login";
  if (!can(person.role, cap)) return "denied";
  if (!needsMfa(person.role, cap) || aal?.current === "aal2") return "ok";
  return aal?.next === "aal2" ? "mfa" : "mfa-setup";
}

/** where to go after an email link: only an /admin page on this site, never elsewhere */
export function safeNext(raw: string | null): string {
  if (!raw || !/^\/admin(\/[\w-]+)*\/?$/.test(raw)) return "/admin";
  return raw;
}
