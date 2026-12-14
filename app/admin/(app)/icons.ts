import {
  BadgePercent, Boxes, Gauge, Library, ShoppingBag, Warehouse, Wrench, Calendar, LifeBuoy, Newspaper, Receipt, ChartColumn, ClipboardList, Factory, FileText, Hammer, House, Inbox, Menu, Package,
  Percent, Search, Settings, Store, Tag, TicketPercent, Truck, Users, type LucideIcon,
} from "lucide-react";
import type { Icon } from "@/lib/admin/nav";

/** the icon for each place in lib/admin/nav.ts; shared by the client nav and server pages */
export const ICONS: Record<Icon, LucideIcon> = {
  house: House, inbox: Inbox, "file-text": FileText, package: Package, hammer: Hammer, truck: Truck, calendar: Calendar,
  boxes: Boxes, "clipboard-list": ClipboardList, factory: Factory, users: Users, tag: Tag, store: Store, chart: ChartColumn,
  settings: Settings, search: Search, menu: Menu, receipt: Receipt, "life-buoy": LifeBuoy, newspaper: Newspaper,
  percent: Percent, "ticket-percent": TicketPercent,
  "shopping-bag": ShoppingBag, wrench: Wrench, "badge-percent": BadgePercent, warehouse: Warehouse, library: Library, gauge: Gauge,
};

/**
 * How each icon moves on hover, focus and when its page opens (CON-86). The keyframes live in
 * shared.css (.nav-ic) and switch off under prefers-reduced-motion. Tools tap, boxes lift, cogs
 * turn, the rest pop.
 */
export type IconMotion = "tap" | "lift" | "turn" | "pop";
export const MOTION: Record<Icon, IconMotion> = {
  house: "lift", inbox: "pop", "file-text": "lift", package: "lift", hammer: "tap", truck: "lift", calendar: "pop",
  boxes: "lift", "clipboard-list": "lift", factory: "pop", users: "pop", tag: "tap", store: "lift", chart: "pop",
  settings: "turn", search: "pop", menu: "pop", receipt: "lift", "life-buoy": "turn", newspaper: "lift",
  percent: "turn", "ticket-percent": "tap",
  "shopping-bag": "lift", wrench: "turn", "badge-percent": "turn", warehouse: "lift", library: "lift", gauge: "turn",
};
