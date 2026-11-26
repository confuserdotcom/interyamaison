/** the two languages; kept apart from lib/site so client code can import them without the dictionaries */
export const locales = ["fr", "en"] as const;
export type Locale = (typeof locales)[number];
