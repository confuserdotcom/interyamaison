"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { stepState } from "@/lib/admin/ui/steps";
import { kitText, type AdminLang } from "@/lib/admin/ui/strings";

/**
 * Where a record stands: request → quote → order, or quote → production → delivery → paid.
 * Answers "where is this?" at a glance (audit X3). `current` is the step key from the database
 * state; map states to keys in the area's labels file, not here.
 */
export function StatusStepper<Key extends string>({
  steps,
  current,
  finished = false,
  late = false,
  lang: forcedLang,
}: {
  steps: readonly { key: Key; label: string; description?: string }[];
  current: Key | string;
  /** the last step is reached and closed (e.g. paid): every step shows a check */
  finished?: boolean;
  /** the current step is overdue: shown in the error colour */
  late?: boolean;
  lang?: AdminLang;
}) {
  const lang = useKitLang(forcedLang);
  const { active } = stepState(
    steps.map((s) => s.key),
    current,
    { lastIsDone: finished },
  );
  return (
    <div data-status-stepper data-step={current}>
      <Stepper activeStep={active} label={kitText(lang).progress} density="compact" horizontalOptions={{ minimumStepWidth: 88, collapsedVariant: "withLabel" }}>
        {steps.map((s, i) => (
          <Step key={s.key} step={i} label={s.label} description={s.description} status={late && i === active ? "error" : undefined} />
        ))}
      </Stepper>
    </div>
  );
}
