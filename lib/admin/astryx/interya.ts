/**
 * The admin's Astryx theme (ADR 0004, ADR 0011): Astryx's neutral black and white scheme. The
 * brand (warm browns, brass, its typefaces) stays on the public site; the admin is a work tool,
 * so ink is the accent and colour is left to status. ADR 0016 adds the Shopify-admin layout of
 * surfaces: a grey frame, a lighter grey canvas, white cards. Values match app/admin/tokens.css so old
 * and new screens agree while the redesign moves page by page. Each pair is [light, dark].
 *
 * This is the SOURCE. The admin loads the BUILT files in ./built (interya.js, interya.css), so
 * styles are there on first paint. After any change here, or after upgrading Astryx, run:
 *   npm run admin:theme
 */
import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

// Ink is the one accent: primary buttons, selected nav, links, focus. Black on white is 18:1,
// near-white on the dark surface 15.6:1.
const INK: [string, string] = ["#171717", "#f2f2f2"];

export const interyaTheme = defineTheme({
  name: "interya",
  extends: neutralTheme,
  tokens: {
    "--color-accent": INK,
    "--color-text-accent": ["#171717", "#f2f2f2"],
    "--color-icon-accent": INK,
    "--color-on-accent": ["#ffffff", "#111111"],
    "--color-accent-muted": ["#ededed", "#2a2a2a"],

    "--color-background-body": ["#f1f1f1", "#161616"],
    "--color-background-surface": ["#ffffff", "#1f1f1f"],
    "--color-background-card": ["#ffffff", "#1f1f1f"],
    "--color-background-popover": ["#ffffff", "#2a2a2a"],
    "--color-background-muted": ["#f3f3f3", "#262626"],
    "--color-background-inverted": ["#171717", "#f2f2f2"],

    "--color-text-primary": ["#171717", "#f2f2f2"],
    "--color-text-secondary": ["#525252", "#c4c4c4"],
    "--color-icon-primary": ["#171717", "#f2f2f2"],
    "--color-icon-secondary": ["#666666", "#a3a3a3"],

    "--color-border": ["#e3e3e3", "#333333"],
    "--color-border-emphasized": ["#d0d0d0", "#444444"],

    "--color-success": ["#276b3f", "#7fcb9e"],
    "--color-success-muted": ["#e5f2ea", "#1c2e23"],
    "--color-error": ["#a33a2b", "#f2907f"],
    "--color-error-muted": ["#fbe9e6", "#3a1f1a"],
    "--color-info": ["#1e5a8a", "#93bde3"],
    "--color-info-muted": ["#e3eef7", "#1b2733"],

    // Shopify-admin proportions (ADR 0016): 12 px cards and panels, 8 px controls.
    "--radius-element": "0.5rem",
    "--radius-container": "0.75rem",

    // The device's own UI font (SF on Apple, Segoe on Windows, Roboto on Android): nothing to
    // download, and it reads as the system the staff already know.
    "--font-family-body": "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    "--font-family-heading": "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
});
