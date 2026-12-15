"use client";
import { fr } from "@/lib/admin/i18n/core";
import { useT } from "@/app/admin/Providers";
import { Copy, MessageCircle, UserPlus } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { ConfirmDialog, FormSection, dangerLook, fieldLook, metaLook, primaryLook, quietLook } from "@/components/admin/ui";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/admin/permissions/matrix";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type InviteState, invite, setActive, setRole } from "./actions";

type Person = { id: string; full_name: string; role: Role; active: boolean; version: number; email: string; pending: boolean };
type Msg = { ok?: string; error?: string };

export function UsersPanel({ me, people }: { me: string; people: Person[] }) {
  const t = useT();
  const [msg, setMsg] = useState<Msg>({});
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState<Person | null>(null);
  const run = (p: () => Promise<Msg>) => start(async () => { setMsg(await p()); setConfirm(null); });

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
        {msg.error && <Alert kind="bad">{msg.error}</Alert>}
        {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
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
    <FormSection title={t("Inviter quelqu'un")} hint={t("Vous recevez un lien à lui envoyer par WhatsApp. Il choisit son mot de passe en l'ouvrant.")}>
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
          <Alert kind="ok">{state.ok} {t("Envoyez-lui ce lien, valable 24 heures et une seule fois.")}</Alert>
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
