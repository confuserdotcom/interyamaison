// A web address made from a title, so nobody has to type one (CON-172, docs/ADMIN-DESIGN.md §4).
// Matches what productForm and journalForm accept: lowercase letters, digits and single dashes.

const LIGATURES: Record<string, string> = { œ: "oe", æ: "ae", ß: "ss" };

export function slugFrom(title: string, max = 80): string {
  const s = title
    .toLowerCase()
    .replace(/[œæß]/g, (c) => LIGATURES[c])
    .normalize("NFD").replace(/[̀-ͯ]/g, "") // é → e
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  // cut on a word when too long, never mid-dash
  return s.length <= max ? s : s.slice(0, max).replace(/-[^-]*$/, "").replace(/-+$/, "");
}
