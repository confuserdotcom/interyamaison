"use client";
import { useEffect } from "react";

/**
 * The UI SDK agent bridge (ADR 0005): `window.agent.snapshot()` lists every UI SDK control on
 * the page with its label, state and actions; `act()` drives them through the same path as a
 * person's input. e2e scripts read it through `scripts/e2e/agent.mjs`, and an agent driving a
 * browser can use it instead of screenshots.
 *
 * On in development and in Vercel preview, never in production: there ON is false, so the
 * bridge's lazy chunk is never fetched and window.agent never exists (checked against a
 * `next start` build, CON-46). Even where it is on, a control
 * marked `data-agent-confirm` (one that writes data, sends a message or touches money) is
 * refused: no `allow` callback is given, so UI SDK answers "Needs a person".
 */
const ON = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";

export function AgentBridge() {
  useEffect(() => {
    if (!ON) return;
    let live = true;
    void import("@ui-sdk/react/agent").then(({ createAgent }) => {
      const w = window as unknown as { agent?: unknown };
      // one bridge per tab: client navigation keeps the layout, but a hot reload re-runs this
      if (live && !w.agent) w.agent = createAgent();
    });
    return () => { live = false; };
  }, []);
  return null;
}
