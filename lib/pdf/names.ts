/** the file name a quote's PDF is saved under, in the client's language */
export const quotePdfName = (number: string, lang: string) => `${lang === "en" ? "Quote" : "Devis"}-${number}.pdf`;
