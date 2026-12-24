"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { Copy, KeyRound, MessageCircle, UserPlus } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { ConfirmDialog, FormSection, dangerLook, fieldLook, metaLook, primaryLook, quietLook, toast } from "@/components/admin/ui";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/admin/permissions/matrix";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type InviteState, invite, resetCode, setActive, setRole } from "./actions";

/** `code`: the 6-digit code of the roles that sign in with one; null for the others */
type Person = { id: string; full_name: string; role: Role; active: boolean; version: number; email: string; pending: boolean; code: "set" | "missing" | null };
type Msg = { ok?: string; error?: string };

export function UsersPanel({ me, people }: { me: string; people: Person[] }) {
  const t = useT();
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState<Person | null>(null);
  const [resetting, setResetting] = useState<Person | null>(null);
  // the answer comes as a toast: on a phone the end of a long team list is far below the row just changed
  const run = (p: () => Promise<Msg>) => start(async () => {
    const r = await p();
    setConfirm(null);
    setResetting(null);
    if (r.error) toast.error(r.error);
    else if (r.ok) toast(r.ok);
  });

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="u-team">
        <h2 id="u-team" className="text-base font-semibold text-[var(--color-text-primary)]">{t("L'équipe")}</h2>
        <ul className="m-0 flex list-none flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] shadow-[var(--shadow-card)] p-0">
          {people.map((p) => (
            <li key={p.id} data-person={p.email} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 flex-col gap-0.5">
                  <strong className="font-semibold text-[var(--color-text-primary)]">{p.full_name}{p.id === me && t(" (vous)")}</strong>
                  <span className={metaLook}>{p.email}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <span data-role={p.role}>
                    <Badge variant={p.role === "owner" ? "info" : "neutral"} label={t(ROLE_LABEL[p.role])} />
                  </span>
                  {!p.active ? (
                    <Badge variant="error" label={t("Accès coupé")} />
                  ) : p.pending ? (
                    <Badge variant="neutral" label={t("Invitation envoyée")} />
                  ) : p.code === "missing" ? (
                    // signed in before, no code now: a fresh reset, or one never set up; asked at the next sign-in
                    <span data-code-missing={p.email} title={t("Un nouveau code lui sera demandé à sa prochaine connexion.")}>
                      <Badge variant="warning" label={t("Code à créer")} />
                    </span>
                  ) : null}
                </span>
              </div>
              {p.id !== me && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={t("Rôle de {name}", { name: p.full_name })}
                    data-role-of={p.email}
                    value={p.role}
                    disabled={busy}
                    className={`${fieldLook} w-auto`}
                    onChange={(e) => { const r = e.currentTarget.value as Role; run(() => setRole(p.id, r, p.version)); }}
                  >
                    {ROLES.map((r) => <option key={r} value={r}>{t(ROLE_LABEL[r])}</option>)}
                  </select>
                  {p.active && p.code === "set" && (
                    <button type="button" className={quietLook} data-reset-code={p.email} disabled={busy} onClick={() => setResetting(p)}>
                      <KeyRound aria-hidden="true" strokeWidth={1.75} size={16} />
                      {t("Réinitialiser le code")}
                    </button>
                  )}
                  {p.active ? (
                    <button type="button" className={dangerLook} data-cut={p.email} disabled={busy} onClick={() => setConfirm(p)}>
                      {t("Couper l'accès")}
                    </button>
                  ) : (
                    <button type="button" className={quietLook} data-restore={p.email} disabled={busy} onClick={() => run(() => setActive(p.id, true, p.version))}>
                      {t("Rétablir l'accès")}
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={confirm ? t("Couper l'accès de {name} ?", { name: confirm.full_name }) : ""}
        description={t("La personne sera déconnectée immédiatement et ne pourra plus ouvrir l'admin.")}
        confirmLabel={confirm ? t("Couper l'accès de {name}", { name: confirm.full_name.split(" ")[0] }) : t("Confirmer")}
        tone="danger"
        confirmProps={confirm ? { "data-cut-confirm": confirm.email } : undefined}
        onConfirm={() => {
          if (!confirm) return;
          const target = confirm;
          run(() => setActive(target.id, false, target.version));
        }}
      />
      <ConfirmDialog
        open={!!resetting}
        onOpenChange={(o) => { if (!o) setResetting(null); }}
        title={resetting ? t("Réinitialiser le code de {name} ?", { name: resetting.full_name }) : ""}
        description={t("Son application ne donnera plus de code valable. À sa prochaine connexion, avec son mot de passe, l'admin lui demandera d'en créer un nouveau sur son téléphone. Si le téléphone a été volé, coupez aussi son accès.")}
        confirmLabel={t("Réinitialiser le code")}
        confirmProps={resetting ? { "data-reset-confirm": resetting.email } : undefined}
        onConfirm={() => {
          if (!resetting) return;
          const target = resetting;
          run(() => resetCode(target.id));
        }}
      />
      <InviteForm />
    </div>
  );
}

const ROLE_HELP = fr("Propriétaire : tout, y compris l'équipe. Gérant : tout sauf l'équipe et la société. Atelier : ventes et production, sans les réglages. Artisan : production, livraisons et stock, sans les prix. Comptable : lecture seule des ventes, achats et rapports.");

function InviteForm() {
  const t = useT();
  const [state, action, pending] = useActionState<InviteState, FormData>(invite, { seq: 0 });
  const [copied, setCopied] = useState(false);
  const v = state.values ?? { name: "", email: "", role: "staff" };
  const message = state.link ? `Bonjour ${state.name}, voici votre accès à l'admin Interya (valable 24 h) : ${state.link}` : "";
  return (
    <FormSection title={t("Inviter quelqu'un")} hint={t("Son lien part par e-mail, et s'affiche ici pour l'envoyer aussi par WhatsApp. Il choisit son mot de passe en l'ouvrant.")}>
      {/* keyed by the answer number: React empties a form after its action, so it is rebuilt from what was typed */}
      <form key={state.seq} action={action} className="flex flex-col gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="i-name" label={t("Nom")}>
            {(a) => <input {...a} name="name" autoComplete="off" maxLength={80} defaultValue={v.name} className={fieldLook} />}
          </Field>
          <Field id="i-email" label="E-mail">
            {(a) => <input {...a} name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="off" defaultValue={v.email} className={fieldLook} />}
          </Field>
        </div>
        <Field id="i-role" label={t("Rôle")} help={t(ROLE_HELP)}>
          {(a) => (
            <select {...a} name="role" defaultValue={v.role} className={fieldLook}>
              {ROLES.map((r) => <option key={r} value={r}>{t(ROLE_LABEL[r])}</option>)}
            </select>
          )}
        </Field>
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        <div>
          <button className={primaryLook} data-invite disabled={pending}>
            <UserPlus aria-hidden="true" strokeWidth={1.75} size={16} />
            {pending ? t("Création…") : t("Créer l'invitation")}
          </button>
        </div>
      </form>
      {state.link && (
        <div className="flex flex-col gap-2" data-invite-ready>
          <Alert kind="ok">
            {state.ok}{" "}
            {state.mailed
              ? t("Rien reçu ? Envoyez-lui ce même lien, valable 24 heures et une seule fois.")
              : t("Envoyez-lui ce lien, valable 24 heures et une seule fois.")}
          </Alert>
          {state.mailed === false && <Alert kind="bad">{t("L'e-mail n'est pas parti.")}</Alert>}
          <input
            readOnly
            value={state.link}
            aria-label={t("Lien d'invitation")}
            data-invite-link
            onFocus={(e) => e.currentTarget.select()}
            className={fieldLook}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={quietLook}
              onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true), () => setCopied(false))}
            >
              <Copy aria-hidden="true" strokeWidth={1.75} size={16} />
              {copied ? t("Lien copié") : t("Copier le lien")}
            </button>
            <a className={quietLook} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" strokeWidth={1.75} size={16} />
              {t("Envoyer par WhatsApp")}
            </a>
          </div>
        </div>
      )}
    </FormSection>
  );
}
