"use client";
import { useSyncExternalStore } from "react";

/** the widths that get the phone's tab bar: below Tailwind's `md` */
const QUERY = "(width < 48rem)";

const subscribe = (fn: () => void) => {
  const m = window.matchMedia?.(QUERY);
  m?.addEventListener("change", fn);
  return () => m?.removeEventListener("change", fn);
};

/**
 * True on a phone-sized window. Only for what CSS cannot do, such as which entries a menu holds:
 * the server always answers "no", so a layout that depended on this would jump as the page loads.
 */
export const usePhone = () => useSyncExternalStore(subscribe, () => window.matchMedia?.(QUERY).matches ?? false, () => false);
