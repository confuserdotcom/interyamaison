import { fieldLook } from "@/components/admin/ui/looks";
import { Field } from "../Field";

/** six digits, the phone's number pad, and the code suggested from SMS or the app where the OS supports it */
export function CodeField({ label, autoFocus }: { label: string; autoFocus?: boolean }) {
  return (
    <Field id="mfa-code" label={label}>
      {(a) => (
        <input
          {...a}
          className={`${fieldLook} text-center text-xl! tracking-[0.4em] tabular-nums md:min-h-11`}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus={autoFocus}
        />
      )}
    </Field>
  );
}
