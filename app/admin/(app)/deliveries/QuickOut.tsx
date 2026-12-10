"use client";
import { Truck } from "lucide-react";
import { useState, useTransition } from "react";
import { quietLook } from "@/components/admin/ui";
import { Alert } from "../../Alert";
import { moveDelivery } from "./actions";

/** "on its way" straight from the deliveries page; marking it delivered happens on the order, with the signature */
export function QuickOut({ id, courier }: { id: string; courier: boolean }) {
  const [pending, run] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <button type="button" className={quietLook} disabled={pending} data-quick-out
        onClick={() => run(async () => setError((await moveDelivery(id, "out")).error))}>
        <Truck aria-hidden="true" size={16} strokeWidth={1.75} />{pending ? "Un instant…" : courier ? "Remis au coursier" : "En route"}
      </button>
      {error && <Alert kind="bad">{error}</Alert>}
    </>
  );
}
