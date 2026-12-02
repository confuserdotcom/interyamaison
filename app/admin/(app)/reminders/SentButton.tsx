"use client";
import { Check } from "lucide-react";
import { useFormStatus } from "react-dom";

export function SentButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-quiet btn-small" disabled={pending} aria-disabled={pending}>
      <Check aria-hidden="true" strokeWidth={1.75} />
      {pending ? "…" : "Envoyé"}
    </button>
  );
}
