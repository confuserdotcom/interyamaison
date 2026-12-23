import type { FormEvent } from "react";

/**
 * `<form action={…} onReset={keepTyped}>`: what was typed stays after a refusal.
 *
 * React empties a form after every action, a refused one too. A cheque with its number, refused for
 * a wrong amount, came back as "Espèces" with no note, and the next tap recorded cash. React asks
 * with the form's own `reset` event, so saying no to it is enough. For forms that close once saved;
 * one that stays open gives its fields a `key` made of the saved value.
 */
export const keepTyped = (e: FormEvent<HTMLFormElement>) => e.preventDefault();

/** the button that opened this form, tapped again: back to the form, never close it on what was typed */
export function backToForm(form: string) {
  document.querySelector<HTMLElement>(`${form} :is(input:not([type="hidden"], [type="radio"]), textarea, button)`)?.focus();
}
