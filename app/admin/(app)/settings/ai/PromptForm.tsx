"use client";
import { useT } from "@/app/admin/Providers";
import { RotateCcw } from "lucide-react";
import { useActionState, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { FormSection, fieldLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui";
import { Alert } from "../../../Alert";
import { savePrompt } from "./actions";

/** one editable instruction; "Texte d'origine" puts the built-in text back */
export function PromptForm({ id, title, help, body, fallback, version }: { id: string; title: string; help: string; body: string; fallback: string; version: number }) {
  const t = useT();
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
    <form action={act} data-prompt={id} key={state.version}>
      <FormSection
        title={title}
        hint={help}
        action={<Badge variant={custom ? "info" : "neutral"} label={custom ? t("Modifié") : t("Texte d'origine")} />}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={state.version ?? version} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`prompt-${id}`} className="sr-only">{title}</label>
          <textarea
            id={`prompt-${id}`}
            name="body"
            rows={12}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck
            data-prompt-body
            className={`${fieldLook} min-h-[220px] py-2`}
          />
          <small className={metaLook}>{text.length} / 4 000</small>
        </div>
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        {state.ok && <Alert kind="ok">{state.ok}</Alert>}
        <div className="flex flex-wrap gap-2">
          <button className={primaryLook} disabled={busy} data-prompt-save>{busy ? t("Enregistrement…") : t("Enregistrer")}</button>
          {custom && (
            <button className={quietLook} name="reset" value="1" disabled={busy} data-prompt-reset>
              <RotateCcw aria-hidden="true" strokeWidth={1.75} size={16} />
              {t("Texte d'origine")}
            </button>
          )}
        </div>
      </FormSection>
    </form>
  );
}
