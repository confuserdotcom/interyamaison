/** The Interya wordmark: a thin arch outline, then the name in the display face. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={className}
      role="img"
      aria-label="Interya"
      style={{ display: "inline-flex", alignItems: "baseline", gap: "0.28em", fontFamily: "var(--font-display), Georgia, serif", fontSize: "1.75rem", lineHeight: 1, color: "inherit" }}
    >
      <svg viewBox="0 0 16 24" aria-hidden="true" focusable="false" style={{ width: "0.53em", height: "0.8em", flex: "none", overflow: "visible", alignSelf: "baseline" }}>
        <path d="M2 23 V8 A6 6 0 0 1 14 8 V23 Z" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span aria-hidden="true">Interya</span>
    </span>
  );
}
