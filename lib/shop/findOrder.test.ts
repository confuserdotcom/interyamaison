import { expect, it } from "vitest";
import { tidyRef } from "./findOrder";
import { clientOrderEmail } from "./storeOrder";

it("reads an order number however it was typed", () => {
  for (const x of ["INT-7K3QXA4M9P", "int-7k3qxa4m9p", " 7K3Q XA4M9P ", "INT 7K3QXA4M9P"]) expect(tidyRef(x)).toBe("INT-7K3QXA4M9P");
});

it("the client's e-mail has the number, the link, every piece and the sums, and escapes what was typed", () => {
  const line = { id: "x", kind: "product" as const, title: "Lune", detail: "Ø 80 cm", qty: 2, unit: 1490, estimate: false, madeToOrder: false, fragile: true };
  const t = { subtotal: 2980, delivery: 0, total: 2980, deposit: 900, balance: 2080, custom: true, estimate: false };
  const m = clientOrderEmail("INT-7K3QXA4M9P", [line], t, { name: "<b>Salma</b> Benali", lang: "fr" });
  expect(m.subject).toContain("INT-7K3QXA4M9P");
  expect(m.text).toContain("/fr/commande/INT-7K3QXA4M9P");
  expect(m.text).toContain("2 × Lune, Ø 80 cm");
  expect(m.text).toContain("Acompte");
  expect(m.html).not.toContain("<b>Salma");
});
