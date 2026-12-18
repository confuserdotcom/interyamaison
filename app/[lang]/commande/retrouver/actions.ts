"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { orderHasPhone, orderPageAllowed } from "@/lib/server/privileged/orderPage";
import { ORDER_REF } from "@/lib/shop/order";
import { tidyRef } from "@/lib/shop/findOrder";

export type FindState = { error: "none" | "rate"; ref: string; phone: string } | null;

/** The order page of a number and its phone (CON-297), counted like the order pages themselves. */
export async function findOrder(_prev: FindState, form: FormData): Promise<FindState> {
  const typed = String(form.get("ref") ?? "").slice(0, 40), phone = String(form.get("phone") ?? "").slice(0, 30);
  const lang = form.get("lang") === "en" ? "en" : "fr";
  if (!(await orderPageAllowed(await headers()))) return { error: "rate", ref: typed, phone };
  const ref = tidyRef(typed);
  if (!ORDER_REF.test(ref) || !(await orderHasPhone(ref, phone))) return { error: "none", ref: typed, phone };
  redirect(`/${lang}/commande/${ref}`);
}
