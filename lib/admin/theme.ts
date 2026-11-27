/** The admin's theme choice: follow the system (no cookie) or force light or dark (D27). */
export type Theme = "system" | "light" | "dark";

export const THEME_COOKIE = "adm-theme";

export function parseTheme(v: string | undefined): Theme {
  return v === "light" || v === "dark" ? v : "system";
}

/** the Set-Cookie / document.cookie string for a choice; "system" clears it */
export function themeCookie(t: Theme): string {
  return t === "system"
    ? `${THEME_COOKIE}=; Path=/admin; Max-Age=0; SameSite=Lax`
    : `${THEME_COOKIE}=${t}; Path=/admin; Max-Age=31536000; SameSite=Lax`;
}

const ORDER: Theme[] = ["system", "light", "dark"];
export function nextTheme(t: Theme): Theme {
  return ORDER[(ORDER.indexOf(t) + 1) % ORDER.length];
}
