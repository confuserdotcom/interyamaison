/**
 * A radio group drawn as cards (CON-130). One card per option: the dot and the label sit on one
 * line, the card 44 px tall at every width (the e2e touch rule checks desktop too). The old `.choice` markup let the
 * dot wrap onto its own line, glued to the card's corner, which read as broken and cramped.
 *
 * It stays a real radio group: native inputs sharing a name, inside the page's own <fieldset> and
 * <legend>. The browser does the group behaviour, arrow keys and Tab included, so nothing here
 * needs a listener.
 *
 * Two pieces, because pages already own their group's <legend> and framing:
 *  - `ChoiceCards`: the cards, a wrapping row. Put it inside your <fieldset>.
 *  - `choiceCardLook`: one card. Use it where a page maps its own markup (e.g. uncontrolled inputs).
 *
 * `grid` lays the cards out evenly (the CON-135 pattern: two side by side from sm up, one on a
 * phone); leave it off for three or more, where an even split would squeeze the words.
 */
import * as React from "react";
import { cn } from "@/lib/admin/cn";

/** one card, no hint: dot and label on one line, centred */
export const choiceCardLook =
  "flex min-h-11 cursor-pointer items-center justify-center gap-2.5 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-card)] px-3 text-sm transition-colors hover:bg-[var(--color-overlay-hover)] has-[:checked]:border-[var(--color-border-emphasized)] has-[:checked]:bg-[var(--color-background-muted)] has-[:checked]:font-medium has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 [&>input]:m-0 [&>input]:size-4 [&>input]:shrink-0 [&>input]:accent-[var(--color-accent)]";

/** one card with a hint: the line becomes two, the words stay centred, the card grows by its content */
export const choiceCardWithHintLook = cn(
  choiceCardLook,
  "flex-col gap-0.5 py-2",
);

/** two cards side by side from a small tablet up, one column on a phone; tops aligned */
export const choiceGridLook = "grid items-start gap-2 sm:grid-cols-2";

export type CardChoice = { value: string; label: string; hint?: string; disabled?: boolean };

/**
 * The cards for a radio group. `name` groups them; `value`/`onChange` when the page holds the state,
 * or leave them out and let a form submit carry the choice (a card the user never touches simply is
 * not sent, exactly as before). `T` is the page's union of values: it types `value` and `onChange`
 * so the page's own setter and narrowing helpers keep working without casts. `inputProps` adds
 * attributes to every radio (`required` keeps the group mandatory), `perInput` differs per value
 * (`data-*-pick` test hooks), `firstRef` lands on the first card, `label` names the group for a
 * screen reader when the page has no visible <legend>. A choice's `hint` is one short line under
 * its label, centred; leave it out and the card stays a single centred line.
 */
export function ChoiceCards<T extends string = string>({
  name,
  value,
  choices,
  onChange,
  className,
  inputProps,
  perInput,
  firstRef,
  label,
}: {
  name: string;
  value?: T;
  choices: CardChoice[];
  onChange?: (value: T) => void;
  /** what each card does, per value: the same `data-*` hooks land on every radio unless `perInput` is given */
  perInput?: Record<string, Record<string, string | boolean | undefined>>;
  className?: string;
  inputProps?: Record<string, string | boolean | undefined>;
  firstRef?: React.Ref<HTMLInputElement>;
  /** accessible name for the group; the page's own <legend> wins, so leave it out when there is one */
  label?: string;
}) {
  return (
    <div className={className ?? choiceGridLook} role={label ? "radiogroup" : undefined} aria-label={label}>
      {choices.map((c, i) => (
        <label key={c.value} className={c.hint ? choiceCardWithHintLook : choiceCardLook}>
          <input
            ref={i === 0 ? firstRef : undefined}
            type="radio"
            name={name}
            value={c.value}
            // controlled only when the page holds the state; otherwise `value` is the starting
            // choice and the browser keeps the pick (a locked `checked` made the card unclickable)
            {...(onChange
              ? { checked: value === c.value, onChange: () => onChange(c.value as T) }
              : { defaultChecked: value === c.value })}
            disabled={c.disabled}
            {...(label ? { "aria-label": label } : null)}
            {...inputProps}
            {...(perInput?.[c.value] as Record<string, string> | undefined)}
          />
          <span>{c.label}</span>
          {c.hint ? <span className="text-xs text-[var(--color-text-secondary)]">{c.hint}</span> : null}
        </label>
      ))}
    </div>
  );
}
