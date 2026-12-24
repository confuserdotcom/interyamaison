"use client";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useSyncExternalStore } from "react";
import { inDoor } from "@/lib/door";

const never = () => () => {};

/** Vercel's visits and speed. Not in the home page's window onto the studio (lib/door.ts): the home page has counted that visit. */
export function VisitCount() {
  const quiet = useSyncExternalStore(never, inDoor, () => false);
  return quiet ? null : <><Analytics /><SpeedInsights /></>;
}
