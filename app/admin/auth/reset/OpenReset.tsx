"use client";
import { startTransition, useEffect, useRef } from "react";
import { openReset } from "./actions";

/** hands the session from the address to the server, and takes it out of the address and the history */
export function OpenReset() {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const q = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, "", window.location.pathname);
    startTransition(() => openReset(q.get("access_token") ?? "", q.get("refresh_token") ?? ""));
  }, []);
  return null;
}
