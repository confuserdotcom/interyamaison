import "server-only";
import type { Role } from "@/lib/admin/permissions/matrix";
import { advisorOn } from "@/lib/ai/claude";

/**
 * Who has the assistant (CON-335). `ASSISTANT_OPEN_TO` is `owner`, then `team` (CON-343); left out,
 * nobody has it. The key alone is not enough: the site's own advisor uses the same one, and setting
 * it there must not switch this on before its security review (CON-342).
 */
export function assistantOpen(role: Role, env: Record<string, string | undefined> = process.env): boolean {
  const to = env.ASSISTANT_OPEN_TO?.trim();
  return advisorOn(env) && (to === "team" || (to === "owner" && role === "owner"));
}
