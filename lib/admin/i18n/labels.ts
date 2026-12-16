/**
 * French label maps that live outside the admin's own files but are shown in it, wrapped in
 * `t(…)` at the point of display. `i18n.test.ts` checks every French label here has English,
 * so a status added in `lib/` without a translation fails the tests. Only the test imports this.
 */
import { CASE_KIND, CASE_STATUS } from "@/lib/aftersales/labels";
import { ROLE_LABEL } from "@/lib/admin/permissions/matrix";
import { ORDER_STATUS as SHOP_ORDER, PAYMENT_LABEL, PAYMENT_STATUS } from "@/lib/admin/orders";
import { MODE_LABEL, SLOT_LABEL } from "@/lib/deliveries/plan";
import { CHANNEL, DEPOSIT_OUTCOME, LINE_KIND, ORDER_STATUS, PAY_KIND, PAY_METHOD, QUOTE_STATUS, QUOTE_TABS } from "@/lib/quotes/labels";
import { BUDGET, BUSINESS, DEADLINE, OUTCOME, SOURCE, STATUS, TABS } from "@/lib/requests/labels";
import { ORDER_STAGES } from "@/lib/orders/next";
import { WEB_LABEL } from "@/lib/orders/list";
import { BOARD, STEP_LABEL } from "@/lib/production/steps";
import { KIND_LABEL as MATERIAL, UNIT_LABEL } from "@/lib/stock/bom";
import { CAL_LABEL, KIND_LABEL as VISIT } from "@/lib/visits/plan";

/** the words of a map: its string values, or the `label` of each entry */
const words = (m: Record<string, string | { label: string }> | readonly { label: string }[]) => Object.values(m).map((v) => (typeof v === "string" ? v : v.label));

export const LABELS: string[] = [
  STATUS, SOURCE, OUTCOME, TABS, BUSINESS, DEADLINE, BUDGET,
  CASE_KIND, CASE_STATUS,
  VISIT, CAL_LABEL, MODE_LABEL, SLOT_LABEL,
  SHOP_ORDER, PAYMENT_STATUS, PAYMENT_LABEL,
  QUOTE_STATUS, LINE_KIND, ORDER_STATUS, QUOTE_TABS, PAY_KIND, PAY_METHOD, DEPOSIT_OUTCOME, CHANNEL,
  MATERIAL, UNIT_LABEL,
  STEP_LABEL, WEB_LABEL, ORDER_STAGES, BOARD,
  ROLE_LABEL,
].flatMap(words).concat(BOARD.flatMap((c) => (c.move ? [c.move] : [])));

