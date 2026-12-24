"use client";
import type { ReactNode } from "react";
import { track } from "@vercel/analytics";
import { type Panel, WALL_EVENT, type Work } from "@/lib/boiserie";

/** down to the wall the visitor composes on this page (components/boiserie/Composer.tsx), opened on a choice */
export function WallLink({ pick, className, children }: { pick: { work?: Work; panel?: Panel }; className?: string; children: ReactNode }) {
  return <a className={className} href="#entree" onClick={() => { dispatchEvent(new CustomEvent(WALL_EVENT, { detail: pick })); track("look_to_wall", pick); }}>{children}</a>;
}
