/**
 * Ticked rows on a list (CON-92): which rows, and the anchor a Shift+click ranges from. Pure, so the
 * kit's useSelection and the tests share it. `order` is the rows as shown, top to bottom.
 */
export type Selection = { ids: ReadonlySet<string>; anchor: string | null };

export const EMPTY: Selection = { ids: new Set(), anchor: null };

/** a click (or x) on a row's box; with Shift, every row from the anchor to this one is ticked */
export function clickRow(s: Selection, id: string, order: readonly string[], range: boolean): Selection {
  const from = s.anchor ? order.indexOf(s.anchor) : -1;
  const to = order.indexOf(id);
  if (range && from >= 0 && to >= 0) {
    const ids = new Set(s.ids);
    for (const x of order.slice(Math.min(from, to), Math.max(from, to) + 1)) ids.add(x);
    return { ids, anchor: s.anchor };
  }
  const ids = new Set(s.ids);
  if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  return { ids, anchor: id };
}

/** a filter or a search hid some rows: they leave the selection, so an action only touches what is seen */
export function keepShown(s: Selection, order: readonly string[]): Selection {
  const shown = new Set(order);
  if ([...s.ids].every((id) => shown.has(id)) && (!s.anchor || shown.has(s.anchor))) return s;
  return { ids: new Set([...s.ids].filter((id) => shown.has(id))), anchor: s.anchor && shown.has(s.anchor) ? s.anchor : null };
}

export const selectedText = (n: number, lang: "fr" | "en") =>
  lang === "en" ? `${n} selected` : `${n} sélectionné${n > 1 ? "s" : ""}`;
