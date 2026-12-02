/** the file name a quote's PDF is saved under, in the client's language */
export const quotePdfName = (number: string, lang: string) => `${lang === "en" ? "Quote" : "Devis"}-${number}.pdf`;

/** the file name an invoice or credit note is saved under: its number says which */
export const invoicePdfName = (number: string) => `${number}.pdf`;
