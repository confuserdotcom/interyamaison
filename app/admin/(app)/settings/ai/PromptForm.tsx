"use client";
import { RotateCcw } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert } from "../../../Alert";
import { savePrompt } from "./actions";

/** one editable instruction; "Texte d'origine" puts the built-in text back */
export function PromptForm({ id, title, help, body, fallback, version }: { id: string; title: string; help: string; body: string; fallback: string; version: number }) {
  const [state, act, busy] = useActionState(savePrompt, { seq: 0, version });
  const [text, setText] = useState(body || fallback);
  // after each answer, show what is now stored. Not done in the reset button's onClick: hiding
  // the button there removes it from the page before the browser sends the form, and nothing is sent
  const [seen, setSeen] = useState(state.seq);
  if (state.seq !== seen) {
    setSeen(state.seq);
    if (state.body !== undefined) setText(state.body || fallback);
  }
  const custom = text.trim() !== fallback.trim();
  return (
    <form action={act} className="card stack" data-prompt={id} key={state.version}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={state.version ?? version} />
      <div className="card-head">
        <h3>{title}</h3>
        <span className={custom ? "pill pill-brass" : "pill"}>{custom ? "Modifié" : "Texte d'origine"}</span>
      </div>
      <p className="help">{help}</p>
      <label className="field">
        <span className="sr-only">{title}</span>
        <textarea name="body" rows={12} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} spellCheck data-prompt-body />
        <small className="meta">{text.length} / 4 000</small>
      </label>
      {state.error && <Alert kind="bad">{state.error}</Alert>}
      {state.ok && <Alert kind="ok">{state.ok}</Alert>}
      <div className="row">
        <button className="btn" disabled={busy} data-prompt-save>{busy ? "Enregistrement…" : "Enregistrer"}</button>
        {custom && (
          <button className="btn btn-quiet" name="reset" value="1" disabled={busy} data-prompt-reset>
            <RotateCcw aria-hidden="true" strokeWidth={1.75} />Texte d&apos;origine
          </button>
        )}
      </div>
    </form>
  );
}
