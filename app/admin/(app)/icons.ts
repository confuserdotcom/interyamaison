import {
  Boxes, CircleHelp, Library, Wallet, Warehouse, Wrench, Calendar, LifeBuoy, Newspaper, Receipt, ChartColumn, ClipboardList, Factory, FileText, Hammer, House, Inbox, Menu, Package,
  Percent, Search, Settings, Store, Tag, TicketPercent, Truck, Users, type LucideIcon,
} from "lucide-react";
import type { Icon } from "@/lib/admin/nav";

/** the icon for each place in lib/admin/nav.ts; shared by the client nav and server pages */
export const ICONS: Record<Icon, LucideIcon> = {
  house: House, inbox: Inbox, "file-text": FileText, package: Package, hammer: Hammer, truck: Truck, calendar: Calendar,
  boxes: Boxes, "clipboard-list": ClipboardList, factory: Factory, users: Users, tag: Tag, store: Store, chart: ChartColumn,
  settings: Settings, search: Search, menu: Menu, receipt: Receipt, "life-buoy": LifeBuoy, newspaper: Newspaper,
  percent: Percent, "ticket-percent": TicketPercent, "circle-help": CircleHelp,
  wrench: Wrench, warehouse: Warehouse, library: Library, wallet: Wallet,
};
