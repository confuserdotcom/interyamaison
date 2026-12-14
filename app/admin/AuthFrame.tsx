import type { ReactNode } from "react";
import { cardLook } from "@/components/admin/ui/looks";

/**
 * The one frame for login, reset and two-step screens: the name, a title, one card with the form,
 * and at most one way out underneath. Centred on every screen, the card 400 px wide at most.
 */
export function AuthFrame({ title, lead, children, foot }: { title: string; lead?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--color-background-body)] px-4 py-10" data-auth>
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <header className="flex flex-col items-center gap-3 text-center">
          <p className="text-[2rem] leading-none font-semibold tracking-tight" aria-hidden="true">Interya</p>
          <h1 className="text-xl font-semibold text-[var(--color-text-primary)]">{title}</h1>
          {lead && <p className="max-w-[34ch] text-[0.9375rem] text-[var(--color-text-secondary)]">{lead}</p>}
        </header>
        <div className={`${cardLook} p-6`}>{children}</div>
        {foot && <div className="flex justify-center text-sm">{foot}</div>}
      </div>
    </main>
  );
}

/** a quiet text link under the card ("Mot de passe oublié", "Retour à la connexion") */
export const authLinkLook =
  "inline-flex min-h-11 cursor-pointer items-center font-medium text-[var(--color-text-primary)] underline decoration-1 underline-offset-4 hover:decoration-2";
