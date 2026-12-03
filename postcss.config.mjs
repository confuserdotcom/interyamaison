// Tailwind 4 for the admin only (ADR 0004). The public site imports no Tailwind CSS, so it
// gets no utilities, preflight or reset from this plugin.
const config = { plugins: { "@tailwindcss/postcss": {} } };
export default config;
