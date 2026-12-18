/** an order number as people type it: "int 7k3q xa4m9p" is INT-7K3QXA4M9P */
export function tidyRef(typed: string): string {
  const s = typed.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^INT/, "");
  return `INT-${s}`;
}
