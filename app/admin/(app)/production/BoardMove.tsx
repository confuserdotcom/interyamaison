"use client";
import { useActionState } from "react";
import { quietLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { type ActState, setOrderStep } from "../orders/actions";

const start: ActState = { seq: 0 };

/** moves a card to the next column: the same change as the order's own step form */
export function BoardMove({ id, version, next, due, label }: { id: string; version: number; next: string; due: string; label: string }) {
  const [state, act, busy] = useActionState(setOrderStep, start);
  return (
    <form action={act} data-board-move={next}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="seq" value={state.seq} />
      <input type="hidden" name="status" value={next} />
      <input type="hidden" name="due_on" value={due} />
      <button className={quietLook} disabled={busy}>{busy ? "…" : label}</button>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
    </form>
  );
}
