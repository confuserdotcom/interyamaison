import { CircleAlert, CircleCheck } from "lucide-react";

/** an error says what happened and how to fix it; success repeats the verb in the past */
export function Alert({ kind, children }: { kind: "bad" | "ok"; children: React.ReactNode }) {
  const Icon = kind === "bad" ? CircleAlert : CircleCheck;
  return (
    <p className={`alert alert-${kind}`} role={kind === "bad" ? "alert" : "status"}>
      <Icon aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
