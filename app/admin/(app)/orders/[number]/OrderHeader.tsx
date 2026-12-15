"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { Banknote, Flag, Hammer, MessageCircle, PackageCheck, Star, Truck, Wrench } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useActionState, useState, useTransition } from "react";
import { ActionMenu, type ActionMenuItem } from "@/components/admin/ui/ActionMenu";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StickyAction } from "@/components/admin/ui/StickyAction";
import type { NextStep } from "@/lib/orders/next";
import { Alert } from "../../../Alert";
import { type ActState, logOrderReply, setOrderStep } from "../actions";
import { PaymentForm } from "./OrderActions";

const start: ActState = { seq: 0 };
const icon = (I: typeof Banknote) => <I aria-hidden="true" strokeWidth={1.75} />;

/**
 * The top of an order (CON-42): who, where it stands, and the ONE next step, worked out by
 * `nextStep` (lib/orders/next.ts). Everything else (the stage by hand, the manager's price and
 * cancel, the reminders) sits in the "…" menu, which points at the sections that hold it.
 */
export function OrderHeader({ id, version, title, subtitle, status, next, from, due, delivering, pay, reminder, review, manager }: {
  id: string; version: number; title: string; subtitle: ReactNode; status: ReactNode;
  next: NextStep | null;
  /** the order's status now, for the wording of "Reprendre la fabrication" */
  from: string;
  /** the promised date, kept as is when the primary moves the stage */
  due: string;
  /** a delivery is already planned or on the road */
  delivering: boolean;
  pay: { left: number; depositLeft: number; today: string; manager: boolean; paid: number };
  /** wa.me links with the message written in, or null */
  reminder: string | null;
  review: string | null;
  manager: boolean;
}) {
  const t = useT();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string>();
  const [, run] = useTransition();
  const [moved, move, moving] = useActionState(setOrderStep, start);

  const primary =
    next?.kind === "payment" ? (
      <button type="button" className="btn" data-next="payment" aria-expanded={paying} onClick={() => setPaying(!paying)}>
        {icon(Banknote)}{next.deposit ? t("Encaisser l'acompte") : t("Encaisser le solde")}
      </button>
    ) : next?.kind === "status" ? (
      <form action={move}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <input type="hidden" name="seq" value={moved.seq} />
        <input type="hidden" name="status" value={next.to} />
        <input type="hidden" name="due_on" value={due} />
        <button className="btn" disabled={moving} data-next="status" data-to={next.to} data-agent-confirm>
          {next.to === "ready" ? <>{icon(PackageCheck)}{t("Marquer prête")}</>
            : from === "on_hold" ? <>{icon(Hammer)}{t("Reprendre la fabrication")}</>
            : <>{icon(Hammer)}{t("Lancer la fabrication")}</>}
        </button>
      </form>
    ) : next?.kind === "delivery" ? (
      <Link className="btn" href="?tab=livraison#livraison" data-next="delivery">
        {icon(Truck)}{delivering ? t("Voir la livraison") : t("Planifier la livraison")}
      </Link>
    ) : next?.kind === "review" && review ? (
      <a className="btn btn-wa" href={review} target="_blank" rel="noopener" data-next="review" data-agent-confirm
        onClick={() => run(async () => setError((await logOrderReply(id, "whatsapp", "Avis demandé sur WhatsApp")).error))}>
        {icon(Star)}{t("Demander un avis")}

      </a>
    ) : null;

  const items: ActionMenuItem[] = [];
  if (reminder && pay.left > 0) {
    const what = pay.depositLeft > 0 ? "Rappel de l'acompte" : fr("Rappel du solde");
    items.push({
      id: "remind", label: pay.depositLeft > 0 ? "Rappeler l'acompte sur WhatsApp" : fr("Rappeler le solde sur WhatsApp"), icon: icon(MessageCircle),
      href: reminder, onClick: () => run(async () => setError((await logOrderReply(id, "whatsapp", what)).error)),
    });
  }
  if (next?.kind !== "payment" && (pay.left > 0 || pay.manager)) {
    items.push({ id: "pay", label: pay.left > 0 ? fr("Noter un paiement") : fr("Noter un remboursement"), icon: icon(Banknote), onClick: () => setPaying(true) });
  }
  if (items.length) items.push({ type: "divider" });
  items.push({ id: "step", label: fr("Changer l'étape ou la date promise"), icon: icon(Flag), href: "#suivi" });
  if (manager) items.push({ id: "manager", label: fr("Changer le prix ou annuler"), icon: icon(Wrench), href: "#gerant" });

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Commandes", href: "/admin/orders" }]} title={title} subtitle={subtitle} status={status}
        primary={primary} more={<ActionMenu items={items} />} stickyOnPhone={!!primary}
      />
      {/* the same primary at the bottom of a phone screen; the header copy hides there */}
      {primary && <StickyAction>{primary}</StickyAction>}
      {(error || moved.error || paying) && (
        <div className="stack">
          {error && <Alert kind="bad">{error}</Alert>}
          {moved.error && <Alert kind="bad">{moved.error}</Alert>}
          {paying && <PaymentForm id={id} {...pay} onDone={() => setPaying(false)} />}
        </div>
      )}
    </>
  );
}
