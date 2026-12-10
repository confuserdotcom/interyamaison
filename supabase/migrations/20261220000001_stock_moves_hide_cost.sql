-- CON-101: purchase prices are for owner, manager and accountant only. materials.cost_c and
-- purchase_lines.unit_cost_c are hidden with column grants, but every receipt also writes the unit
-- price into stock_moves.cost_c, and the whole table was granted to authenticated. Any team role
-- (artisan and staff included) read every purchase price from it.
--
-- Same fix as materials: grant every column except cost_c. Nothing in the app reads
-- stock_moves.cost_c, and move_list (the history the stock page shows) does not select it.
-- Functions that need it (apply_move, order_cost, the dashboard) are security definer and keep it.
-- A new column on stock_moves must be added to this grant to be readable.

revoke select on public.stock_moves from authenticated;
grant select (id, material_id, kind, qty, reason, order_id, created_at, created_by) on public.stock_moves to authenticated;
