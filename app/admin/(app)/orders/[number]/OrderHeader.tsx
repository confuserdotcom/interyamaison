"use client";
import { useT } from "@/app/admin/Providers";
import { backToForm } from "@/lib/admin/forms";
import { Banknote, Ban, FileText, Hammer, Link2, PackageCheck, Star, Tag, Truck } from "lucide-react";
import { type ReactNode, useCallback, useState, useTransition } from "react";
import { type ActionMenuItem, ConfirmDialog, InlineInput, RecordLayout, type RecordAction, SelectField, WhatsAppIcon, toast, usePane } from "@/components/admin/ui";
import type { NextStep } from "@/lib/orders/next";
import { ORDER_STATUS, ORDER_STEPS, type OrderStatus } from "@/lib/quotes/labels";
import { isMailed } from "@/lib/track/messages";
import { play } from "@/lib/admin/sound";
import { Alert } from "../../../Alert";
import { ClientLink } from "../../ClientLink";
import { logOrderReply, moveOrderStep, saveOrderDue } from "../actions";
import { useTabHref } from "./OrderTabs";
import { ManagerForms, PaymentForm } from "./OrderActions";

const icon = (I: typeof Banknote) => <I aria-hidden="true" strokeWidth={1.75} />;

/**
 * The step, in the facts (CON-183): the one place besides the primary where it changes. Some steps
 * are announced to the client (`isMailed`), and a message cannot be undone: picking one asks first.
 */
function StepField({ id, version, status }: { id: string; version: number; status: OrderStatus }) {
  const t = useT();
  const [want, setWant] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string>();
  const label = (s: OrderStatus) => t(ORDER_STATUS[s]);
  // "Terminée" is "Livrée" for the client: news only when it was not delivered yet (see moveOrderStep)
  const tells = want === "done" ? status !== "delivered" : want !== null && isMailed(want);
  return (
    <div className="flex min-w-0 flex-col" data-step-field>
      <SelectField
        label={t("Étape")}
        options={ORDER_STEPS.map((s) => ({ value: s, label: label(s) }))}
        value={status}
        onValueChange={(v) => v && v !== status && setWant(v as OrderStatus)}
        error={error}
        triggerProps={{ "data-step-control": "" }}
        className="w-full min-w-0 [&_button]:max-w-none"
      />
      <ConfirmDialog
        open={want !== null}
        onOpenChange={(open) => !open && setWant(null)}
        title={want ? t("Passer la commande à « {step} » ?", { step: label(want) }) : ""}
        description={tells ? t("Le client peut en recevoir un message automatique, par WhatsApp ou par e-mail.") : t("Le client ne reçoit pas de message pour cette étape.")}
        confirmLabel={want ? t("Passer à « {step} »", { step: label(want) }) : ""}
        confirmProps={{ "data-step-confirm": "" }}
        onConfirm={async () => {
          if (!want) return;
          const r = await moveOrderStep(id, version, want);
          setError(r.error);
          if (r.error) return;
          // the order reaches the client: the one step that earns the celebration (CON-348)
          if (want === "delivered") play("celebration");
          toast(`${t("Étape")} → ${label(want)}`);
        }}
      />
    </div>
  );
}

/**
 * An order on the record page (spec D4, CON-183; CON-42 before it): who, where it stands, and the
 * ONE next step, worked out by `nextStep` (lib/orders/next.ts). Sending to the client (reminders,
 * the tracking link, the quote PDF, the review) is in "Envoyer ▾"; a payment, the price and
 * cancelling are in "…". The step changes in the facts or by the primary, nowhere else.
 */
export function OrderRecord({ id, version, title, status, badges, next, due, delivering, pay, agreed, held, cancelled, send, link, review, manager, quote, intro, facts, children }: {
  id: string; version: number; title: string; status: OrderStatus;
  /** the agreed price and what a courier still holds, in centimes: the manager's price and cancel forms start from them */
  agreed: number; held: number;
  /** the step, then "Payée", "Chez le coursier" or "Acompte attendu" */
  badges: ReactNode;
  next: NextStep | null;
  /** the promised date as yyyy-mm-dd, or "" */
  due: string;
  /** a delivery is already planned or on the road */
  delivering: boolean;
  pay: { left: number; depositLeft: number; today: string; manager: boolean; paid: number };
  cancelled: boolean;
  /** wa.me links with the message written in, or null */
  send: { reminder: string | null; track: string | null };
  /** the client's tracking link, managed from "…"; null when there is none or the order is cancelled */
  link: { id: string; url: string; expires_at: string | null; expired: boolean; path: string } | null;
  review: string | null;
  manager: boolean;
  quote: string | null;
  /** under the title: the stepper, or why it was cancelled */
  intro: ReactNode;
  /** read-only facts after the step and the date: money, client, links */
  facts: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const tabHref = useTabHref();
  const pane = usePane();
  const [open, setOpen] = useState<"pay" | "price" | "cancel" | "link" | null>(null);
  const [error, setError] = useState<string>();
  const [moving, run] = useTransition();
  // stable: the forms below close from an effect that depends on it
  const close = useCallback(() => setOpen(null), []);
  const log = (body: string) => run(async () => setError((await logOrderReply(id, "whatsapp", body)).error));
  const move = (to: OrderStatus) => run(async () => {
    const r = await moveOrderStep(id, version, to);
    setError(r.error);
    if (r.error) return;
    if (to === "delivered") play("celebration");
    const said = `${t("Étape")} → ${t(ORDER_STATUS[to])}`;
    // beside the list, the next order comes up (spec D9); on its own page the person sees what they did
    if (pane) pane.advance(said);
    else toast(said);
  });

  // already on the Livraison tab, the link goes nowhere: the tap opens the form there, or goes back to it
  const planHere = () => {
    if (delivering) return;
    document.querySelector<HTMLElement>("[data-delivery-new]")?.click();
    backToForm("[data-delivery-form]");
  };

  const primary: RecordAction | undefined =
    next?.kind === "payment" ? { label: next.deposit ? t("Encaisser l'acompte") : t("Encaisser le solde"), icon: icon(Banknote), onSelect: () => (open === "pay" ? backToForm("[data-payment-form]") : setOpen("pay")), data: { next: "payment" } }
    : next?.kind === "status" ? {
      label: next.to === "ready" ? t("Marquer prête") : status === "on_hold" ? t("Reprendre la fabrication") : t("Lancer la fabrication"),
      icon: icon(next.to === "ready" ? PackageCheck : Hammer), busy: moving, onSelect: () => move(next.to as OrderStatus), data: { next: "status", to: next.to, "agent-confirm": "" },
    }
    : next?.kind === "delivery" ? { label: delivering ? t("Voir la livraison") : t("Planifier la livraison"), icon: icon(Truck), href: `${tabHref("livraison")}#livraison`, onSelect: planHere, data: { next: "delivery" } }
    : next?.kind === "review" && review ? { label: t("Demander un avis"), icon: icon(Star), href: review, external: true, onSelect: () => log("Avis demandé sur WhatsApp"), data: { next: "review", "agent-confirm": "" } }
    : undefined;

  // everything that goes to the client
  const sendItems: ActionMenuItem[] = [];
  if (send.reminder && pay.left > 0) {
    const what = pay.depositLeft > 0 ? "Rappel de l'acompte" : "Rappel du solde";
    sendItems.push({ id: "remind", label: pay.depositLeft > 0 ? t("Rappeler l'acompte sur WhatsApp") : t("Rappeler le solde sur WhatsApp"), icon: <WhatsAppIcon />, href: send.reminder, target: "_blank", rel: "noopener", onClick: () => log(what) });
  }
  if (send.track) sendItems.push({ id: "track", label: t("Envoyer le lien de suivi sur WhatsApp"), icon: <WhatsAppIcon />, href: send.track, target: "_blank", rel: "noopener", onClick: () => log("Lien de suivi envoyé") });
  if (review && next?.kind !== "review") sendItems.push({ id: "review", label: t("Demander un avis sur WhatsApp"), icon: <WhatsAppIcon />, href: review, target: "_blank", rel: "noopener", onClick: () => log("Avis demandé sur WhatsApp") });
  if (quote) sendItems.push({ id: "pdf", label: t("Devis {n} en PDF", { n: quote }), icon: icon(FileText), href: `/admin/quotes/${quote}/pdf`, target: "_blank", rel: "noopener" });

  // the rest, in the order the team reaches for it; cancelling last, after a divider
  const items: ActionMenuItem[] = [];
  if (next?.kind !== "payment" && !cancelled && (pay.left > 0 || pay.manager)) {
    items.push({ id: "pay", label: pay.left > 0 ? t("Noter un paiement") : t("Noter un remboursement"), icon: icon(Banknote), onClick: () => setOpen("pay") });
  }
  if (link) items.push({ id: "link", label: t("Lien de suivi du client"), icon: icon(Link2), onClick: () => setOpen("link") });
  if (manager) {
    items.push({ id: "price", label: t("Changer le prix"), icon: icon(Tag), onClick: () => setOpen("price") });
    items.push({ type: "divider" });
    items.push({ id: "cancel", label: t("Annuler la commande"), icon: icon(Ban), variant: "destructive", onClick: () => setOpen("cancel") });
  }

  return (
    <RecordLayout
      back={{ label: t("Commandes"), href: "/admin/orders" }}
      title={title}
      status={<span className="flex flex-wrap items-center gap-2">{badges}</span>}
      primary={cancelled ? undefined : primary}
      send={cancelled ? [] : sendItems}
      menu={items}
      intro={
        <>
          {intro}
          {error && <Alert kind="bad">{error}</Alert>}
          {open === "pay" && <PaymentForm id={id} {...pay} onDone={close} />}
          {open === "link" && link && <ClientLink link={link} path={link.path} manager={manager} orderId={id} whatsapp={send.track} />}
          {(open === "price" || open === "cancel") && <ManagerForms id={id} version={version} agreed={agreed} paid={pay.paid + held} open={open} onDone={close} />}
        </>
      }
      facts={
        <>
          {!cancelled && <StepField id={id} version={version} status={status} />}
          {!cancelled && <InlineInput type="date" label={t("Date promise au client")} value={due} save={(d) => saveOrderDue(id, d)} format={(d) => (d ? new Intl.DateTimeFormat(t.lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d)) : "")} />}
          {facts}
        </>
      }
    >
      {children}
    </RecordLayout>
  );
}
