/** six digits, the phone's number pad, and the code suggested from SMS or the app where the OS supports it */
export function CodeField({ label, autoFocus }: { label: string; autoFocus?: boolean }) {
  return (
    <label>
      {label}
      <input
        className="code-input"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        placeholder="000000"
        required
        autoFocus={autoFocus}
      />
    </label>
  );
}
