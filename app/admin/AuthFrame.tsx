import type { ReactNode } from "react";

/** The one frame for login, reset and two-step screens. */
export function AuthFrame({ title, lead, children, foot }: { title: string; lead?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-box">
        <header className="auth-head">
          <p className="wordmark" aria-hidden="true">Interya</p>
          <h1>{title}</h1>
          {lead && <p className="meta">{lead}</p>}
        </header>
        <div className="card">{children}</div>
        {foot && <div className="auth-foot">{foot}</div>}
      </div>
    </main>
  );
}
