// What a request form shows when "the request is sent" did not come (CON-286): the error
// text, the fields marked invalid, the send button and whether the consent box is ticked.
// A failing check prints it, so the next failure in CI explains itself.
export async function formState(b, scope = "form") {
  return b.ev(`(() => {
    const s = document.querySelector(${JSON.stringify(scope)});
    if (!s) return "no ${scope.replace(/"/g, "'")} on the page (" + location.pathname + ")";
    const btn = s.querySelector("button[data-request], button[type=submit]");
    const consent = s.querySelector('input[name="consent"]');
    return JSON.stringify({
      path: location.pathname,
      error: [...s.querySelectorAll('[role="alert"], .form-error')].map((e) => e.textContent.trim()).filter(Boolean),
      invalid: [...s.querySelectorAll('[aria-invalid="true"]')].map((e) => e.name || e.id || e.tagName),
      button: btn ? { text: btn.textContent.trim(), disabled: btn.disabled } : null,
      consent: consent ? consent.checked : null,
      focus: document.activeElement?.name || document.activeElement?.tagName,
    });
  })()`);
}
