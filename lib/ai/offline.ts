/**
 * Whether an AI provider error means the advisor is off for everyone, not that this one question
 * failed (CON-385): a key that is wrong or revoked (401, 403), or an account out of credit or
 * over its spend cap. Then the advisor answers as it does without a key ("off": the panel says so
 * and offers WhatsApp, with no box to type into), instead of letting each visitor type a question
 * and get "try again". A busy or failing provider (429, 5xx, a time-out) is a passing failure:
 * the visitor may try again.
 */
export function advisorOffFor(status: number | undefined, message = ""): boolean {
  if (status === 401 || status === 403) return true;
  return status === 400 && /credit balance|spend(ing)? (limit|cap)|billing/i.test(message);
}
