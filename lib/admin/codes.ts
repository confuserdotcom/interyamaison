// Codes and amounts read from what a person types, shared by the product page and the catalogue sheets.

/** a short code from a name: "60 × 90 cm" is 60x90, "Laiton brossé" is laiton-brosse */
export function codeFrom(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, "$1x").replace(/ø/g, " ").replace(/\bcm\b/g, " ")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40).replace(/-+$/, "");
}

/** a whole number of dirhams: "1 890", "1890 DH" and "1890 MAD" read as 1890; blank is `blank` */
export function readDirhams(s: string, blank: number | null): number | null {
  const t = s.replace(/[\s  ]/g, "").replace(/(dh|mad|dhs)$/i, "");
  if (t === "") return blank;
  return /^\d+$/.test(t) ? Number(t) : null;
}
