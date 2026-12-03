/**
 * The admin's Astryx theme (ADR 0004): Astryx's neutral theme with Interya's warm palette.
 * Values come from app/admin/tokens.css (docs/ADMIN-DESIGN.md) so old and new screens match
 * while the redesign moves page by page. Each pair is [light, dark].
 *
 * This is the SOURCE. The admin loads the BUILT files in ./built (interya.js, interya.css), so
 * styles are there on first paint. After any change here, or after upgrading Astryx, run:
 *   npm run admin:theme
 */
import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

// Brass is the one accent: primary buttons, selected nav, links. Light #8a6434 on white is
// 5.3:1 (AA); dark #c9a06a under dark ink #161311 is 7.7:1.
const BRASS: [string, string] = ["#8a6434", "#c9a06a"];

export const interyaTheme = defineTheme({
  name: "interya",
  extends: neutralTheme,
  tokens: {
    "--color-accent": BRASS,
    "--color-text-accent": ["#7a5a2e", "#d9b47e"],
    "--color-icon-accent": BRASS,
    "--color-on-accent": ["#ffffff", "#161311"],
    "--color-accent-muted": ["#f4ece1", "#33291d"],

    "--color-background-body": ["#f6f6f4", "#161311"],
    "--color-background-surface": ["#ffffff", "#1f1b18"],
    "--color-background-card": ["#ffffff", "#1f1b18"],
    "--color-background-popover": ["#ffffff", "#27221e"],
    "--color-background-muted": ["#efeeeb", "#27221e"],
    "--color-background-inverted": ["#2b211c", "#f2eeea"],

    "--color-text-primary": ["#2b211c", "#f2eeea"],
    "--color-text-secondary": ["#5e534c", "#c9c0b8"],
    "--color-icon-primary": ["#2b211c", "#f2eeea"],
    "--color-icon-secondary": ["#6f665f", "#a39990"],

    "--color-border": ["#e4e0dc", "#3a332e"],
    "--color-border-emphasized": ["#cfc9c3", "#4a423c"],

    "--color-success": ["#276b3f", "#7fcb9e"],
    "--color-success-muted": ["#e5f2ea", "#1c2e23"],
    "--color-error": ["#a33a2b", "#f2907f"],
    "--color-error-muted": ["#fbe9e6", "#3a1f1a"],
    "--color-info": ["#1e5a8a", "#93bde3"],
    "--color-info-muted": ["#e3eef7", "#1b2733"],

    // Manrope (lib/fonts.ts adminFontVars) instead of Figtree: no second UI font to download
    "--font-family-body": "var(--font-text, Manrope), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    "--font-family-heading": "var(--font-text, Manrope), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
  },
});
