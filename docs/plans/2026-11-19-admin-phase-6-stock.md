# Admin phase 6: stock of materials

Spec: `docs/specs/2026-11-18-admin-panel-design.md`, section 17. Split in two PRs.

## 6a: materials, bill of materials, reserve and use, alerts, cost and margin

**Data** (migration `20261126000001_stock.sql`, enums in `…000000_stock_enums.sql` if needed):
- `suppliers`: name, phone, email, note, active.
- `materials`: name, `kind` (glass, frame, led, driver, antifog, mount, fixing, packaging, other),
  `variant` (glass `clear-4`, frame `brass`, mount `wall`; null for the rest), `unit` (m2, m, piece),
  `cost_c` per unit, `supplier_id`, `min_qty`, `on_hand` numeric(12,3), active, version.
  One active material per (kind, variant): that is how a design finds its material.
- `stock_moves`: material, `kind` (receive, use, adjust, count), qty (signed), cost_c, reason,
  order_id, created_by. The only way `on_hand` changes.
- `reservations`: order_id, item_id, material_id, qty, `state` (reserved, used, released).
- View `material_list`: on_hand, reserved, available = on_hand - reserved, low = available < min_qty.
- Functions (security definer, team only; prices and costs manager only):
  `save_material`, `save_supplier`, `move_stock(material, kind, qty, cost_c, reason)`,
  `reserve_order(order, needs jsonb)` (replaces the order's reserved rows; used rows stay),
  trigger on `production_steps`: the `cut` step done turns the item's reservations into `used`
  and writes `use` moves; undone turns them back. Trigger on `orders`: cancelled releases
  what is still reserved.
- `order_cost(order)`: material cost from used, else reserved, rows (manager only).

**Rules** (`lib/stock/bom.ts`, pure, Vitest): from a design's `spec` (shape, width, height,
qty, frame, thickness, glass, led, antifog, mount) using `outline`, `area`, `perimeter` from
`lib/mirror.ts`:
- glass m² = outline area × (1 + waste), waste 15 % for round shapes, 10 % otherwise;
- frame m = perimeter + 10 % joints, only when frame ≠ none, variant = frame finish;
- LED m = perimeter (back) or perimeter × 0.9 (front), plus one driver;
- one anti-fog pad when antifog; one mount (wall or floor); one packaging box;
- all × the item's quantity × spec.qty (mirrors in a row).
Items without a design (measured on site) get no automatic needs; the order page lets
the team add materials by hand.

**Screens**:
- `/admin/stock`: list with available, reserved, minimum, low first; search; filter by kind.
  Add or edit a material (manager); receive, adjust with a reason (team).
- `/admin/stock/suppliers`: list and edit.
- Order page: "Matériaux" card, what is reserved or used, "Recalculer", add by hand;
  material cost and margin for the manager.
- Home: "Stock bas" card when anything is under its minimum. Nav item "Stock".
- Accepting a quote reserves the order's materials (server action after `accept_quote`).

**Tests**: DB (reserve, use on cut, release on cancel, moves, roles, outsiders), unit (bom),
browser `scripts/e2e/stock.mjs` at 1440 and 390.

## 6b: purchases, counts, quote check

- Purchase orders: supplier, lines, PDF to send by WhatsApp or email, receive (all or part)
  adds stock with cost.
- Count screen for the phone: type what is on the shelf, differences saved with a reason.
- Quote builder: "Stock suffisant" or what is missing, and the supplier lead time.
