"use client";
import { useKitLang } from "@/lib/admin/lang-context";
import { Step, Stepper } from "@astryxdesign/core/Stepper";
import { stepState, stepSummary } from "@/lib/admin/ui/steps";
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
  const t = kitText(lang);
  const sum = stepSummary(steps, current);
  return (
    <div data-status-stepper data-step={current}>
      {/* phone: four labels do not fit side by side, so one line and a bar (spec D13) */}
      <div className="sm:hidden" data-step-summary>
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
          <span
            className={
              late
                ? "font-semibold text-[var(--color-text-error)]"
                : "font-semibold text-[var(--color-text-primary)]"
            }
          >
            {t.stepOf(sum.number, sum.total)} · {sum.label}
          </span>
          {sum.next && !finished ? (
            <span className="text-[var(--color-text-secondary)]">
              {t.nextStep(sum.next)}
            </span>
          ) : null}
        </div>
        <div
          role="progressbar"
          aria-label={t.progress}
          aria-valuemin={0}
          aria-valuemax={sum.total}
          aria-valuenow={finished ? sum.total : sum.number}
          aria-valuetext={`${t.stepOf(sum.number, sum.total)} · ${sum.label}`}
          className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--color-border)]"
        >
          <div
            className={
              late
                ? "h-full rounded-full bg-[var(--color-icon-error)] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                : "h-full rounded-full bg-[var(--color-text-primary)] transition-[width] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
            }
            style={{ width: `${finished ? 100 : sum.percent}%` }}
          />
        </div>
      </div>
      <div className="hidden sm:block">
        <Stepper
          activeStep={active}
          label={t.progress}
          density="compact"
          horizontalOptions={{
            minimumStepWidth: 88,
            collapsedVariant: "withLabel",
          }}
        >
          {steps.map((s, i) => (
            <Step
              key={s.key}
              step={i}
              label={s.label}
              description={s.description}
              status={late && i === active ? "error" : undefined}
            />
          ))}
        </Stepper>
      </div>
    </div>
  );
}
