// The web address of a new article or product follows its title as it is typed (CON-172):
// nobody has to invent "miroir-arche-laiton". Once someone edits the address by hand, it stays theirs.
import { slugFrom } from "@/lib/admin/slug";

export function followTitle(title: HTMLInputElement) {
  const slug = title.form?.elements.namedItem("slug");
  if (slug instanceof HTMLInputElement && !slug.readOnly && slug.dataset.typed !== "1") slug.value = slugFrom(title.value);
}

/** props for the address field: marks it as hand-typed when its value no longer matches the title */
export const slugProps = (slug: string, title: string) => ({
  "data-typed": slug && slug !== slugFrom(title) ? "1" : undefined,
  onInput: (ev: React.FormEvent<HTMLInputElement>) => { ev.currentTarget.dataset.typed = ev.currentTarget.value ? "1" : ""; },
});
