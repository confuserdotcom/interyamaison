import { gate } from "@/lib/auth/access";
import type { Command, Ctx, Outcome } from "./types";

/**
 * Runs a command for the person in `ctx`, in the same order for every caller:
 * 1. permission and second step, with the same rule as the screens (`gate`, D5), answered instead of redirected;
 * 2. the input, against the command's schema (paths of the wrong fields, no values: they may be personal data);
 * 3. the command itself.
 * Permission comes first so a refused caller learns nothing about the expected input.
 */
export async function execute<I, R, C>(cmd: Command<I, R, C>, raw: unknown, ctx: Ctx): Promise<Outcome<R, C>> {
  const g = gate(ctx.staff, cmd.cap, ctx.aal);
  if (g !== "ok") return { ok: false, refused: g };
  const input = cmd.input.safeParse(raw);
  if (!input.success) return { ok: false, malformed: input.error.issues.map((i) => `${i.path.join(".") || "(input)"}: ${i.code}`) };
  return cmd.run(ctx, input.data);
}
