import type { Cap } from "@/lib/admin/permissions/matrix";
import { clientsView } from "@/app/admin/(app)/clients/spec";
import { deliveriesView } from "@/lib/deliveries/view";
import { invoicesView } from "@/lib/invoices/view";
import { ordersView } from "@/lib/orders/view";
import { productionView } from "@/lib/production/view";
import { quotesView } from "@/lib/quotes/view";
import { inboxView } from "@/lib/requests/view";
import { suppliersView } from "@/lib/stock/suppliersView";
import { stockView } from "@/lib/stock/view";
import type { ViewSpec } from "./query";

/**
 * The list pages that can have saved views (ADR 0007, CON-90): their address, their view spec and
 * the capability that opens them. The capability must match `public.view_page_cap` in the
 * `admin_views` migration, which is what the database checks; `pages.test.ts` keeps the two equal.
 * A page joins this list once it reads its address with `defineView`.
 */
export const VIEW_PAGES = {
  clients: { href: "/admin/clients", spec: clientsView, cap: "sales.read" },
  orders: { href: "/admin/orders", spec: ordersView, cap: "sales.read" },
  requests: { href: "/admin/requests", spec: inboxView, cap: "sales.read" },
  quotes: { href: "/admin/quotes", spec: quotesView, cap: "sales.read" },
  invoices: { href: "/admin/invoices", spec: invoicesView, cap: "invoices.read" },
  production: { href: "/admin/production", spec: productionView, cap: "production.work" },
  deliveries: { href: "/admin/deliveries", spec: deliveriesView, cap: "deliveries.read" },
  stock: { href: "/admin/stock", spec: stockView, cap: "stock.read" },
  suppliers: { href: "/admin/stock/suppliers", spec: suppliersView, cap: "stock.read" },
} as const satisfies Record<string, { href: string; spec: ViewSpec; cap: Cap }>;

export type ViewPage = keyof typeof VIEW_PAGES;

export const isViewPage = (p: unknown): p is ViewPage => typeof p === "string" && Object.hasOwn(VIEW_PAGES, p);
