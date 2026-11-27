"use client";
import { Copy, MessageCircle, UserPlus } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/admin/permissions/matrix";
import { Alert } from "../../../Alert";
import { Field } from "../../../Field";
import { type InviteState, invite, setActive, setRole } from "./actions";

type Person = { id: string; full_name: string; role: Role; active: boolean; version: number; email: string; pending: boolean };
type Msg = { ok?: string; error?: string };

export function UsersPanel({ me, people }: { me: string; people: Person[] }) {
  const [msg, setMsg] = useState<Msg>({});
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState<string | null>(null);
  const run = (p: () => Promise<Msg>) => start(async () => { setMsg(await p()); setConfirm(null); });

  return (
    <div className="stack">
      <section className="section" aria-labelledby="u-team">
        <h2 id="u-team">L&apos;équipe</h2>
        <ul className="list">
          {people.map((p) => (
            <li key={p.id} data-person={p.email}>
              <div className="list-main">
                <span className="who">
                  <strong>{p.full_name}{p.id === me && " (vous)"}</strong>
                  <span className="meta">{p.email}</span>
                </span>
                <span className="row">
                  <span className={p.role === "owner" ? "pill pill-brass" : "pill"} data-role={p.role}>{ROLE_LABEL[p.role]}</span>
                  {!p.active ? <span className="pill pill-bad">Accès coupé</span> : p.pending && <span className="pill">Invitation envoyée</span>}
                </span>
              </div>
              {p.id !== me && (
                <div className="list-actions">
                  <select aria-label={`Rôle de ${p.full_name}`} data-role-of={p.email} value={p.role} disabled={busy}
                    onChange={(e) => { const r = e.currentTarget.value as Role; run(() => setRole(p.id, r, p.version)); }}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  {p.active && confirm !== p.id && (
                    <button type="button" className="btn btn-danger btn-small" data-cut={p.email} disabled={busy} onClick={() => setConfirm(p.id)}>Couper l&apos;accès</button>
                  )}
                  {p.active && confirm === p.id && (
                    <>
                      <button type="button" className="btn btn-danger btn-small" data-cut-confirm={p.email} disabled={busy} onClick={() => run(() => setActive(p.id, false, p.version))}>
                        Confirmer : couper l&apos;accès de {p.full_name.split(" ")[0]}
                      </button>
                      <button type="button" className="btn btn-quiet btn-small" onClick={() => setConfirm(null)}>Annuler</button>
                    </>
                  )}
                  {!p.active && (
                    <button type="button" className="btn btn-quiet btn-small" data-restore={p.email} disabled={busy} onClick={() => run(() => setActive(p.id, true, p.version))}>Rétablir l&apos;accès</button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {msg.error && <Alert kind="bad">{msg.error}</Alert>}
        {msg.ok && <Alert kind="ok">{msg.ok}</Alert>}
      </section>
      <InviteForm />
    </div>
  );
}

const ROLE_HELP = "Propriétaire : tout, y compris l'équipe. Gérant : tout sauf l'équipe et la société. Atelier : ventes et production, sans les réglages. Artisan : production, livraisons et stock, sans les prix. Comptable : lecture seule des ventes, achats et rapports.";

function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(invite, { seq: 0 });
  const [copied, setCopied] = useState(false);
  const v = state.values ?? { name: "", email: "", role: "staff" };
  const message = state.link ? `Bonjour ${state.name}, voici votre accès à l'admin Interya (valable 24 h) : ${state.link}` : "";
  return (
    <section className="card stack" aria-labelledby="u-invite">
      <div className="stack-s">
        <h2 id="u-invite">Inviter quelqu&apos;un</h2>
        <p className="help">Vous recevez un lien à lui envoyer par WhatsApp. Il choisit son mot de passe en l&apos;ouvrant.</p>
      </div>
      {/* keyed by the answer number: React empties a form after its action, so it is rebuilt from what was typed */}
      <form key={state.seq} action={action} className="stack" noValidate>
        <div className="grid-2">
          <Field id="i-name" label="Nom">{(a) => <input {...a} name="name" autoComplete="off" maxLength={80} defaultValue={v.name} />}</Field>
          <Field id="i-email" label="E-mail">{(a) => <input {...a} name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="off" defaultValue={v.email} />}</Field>
        </div>
        <Field id="i-role" label="Rôle" help={ROLE_HELP}>
          {(a) => (
            <select {...a} name="role" defaultValue={v.role}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          )}
        </Field>
        {state.error && <Alert kind="bad">{state.error}</Alert>}
        <div>
          <button className="btn" data-invite disabled={pending}>
            <UserPlus aria-hidden="true" strokeWidth={1.75} />
            {pending ? "Création…" : "Créer l'invitation"}
          </button>
        </div>
      </form>
      {state.link && (
        <div className="stack-s" data-invite-ready>
          <Alert kind="ok">{state.ok} Envoyez-lui ce lien, valable 24 heures et une seule fois.</Alert>
          <input readOnly value={state.link} aria-label="Lien d'invitation" data-invite-link onFocus={(e) => e.currentTarget.select()} />
          <div className="row">
            <button type="button" className="btn btn-quiet btn-small"
              onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true), () => setCopied(false))}>
              <Copy aria-hidden="true" strokeWidth={1.75} />
              {copied ? "Lien copié" : "Copier le lien"}
            </button>
            <a className="btn btn-quiet btn-small" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" strokeWidth={1.75} />
              Envoyer par WhatsApp
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
