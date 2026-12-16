"use client";
import { useSyncExternalStore } from "react";

const subscribe = (fn: () => void) => {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
};

/**
 * False when the device says it has no connection. "True" only means "maybe": a save can still
 * fail, and `useInlineSave` handles that. The server always renders the page as online.
 */
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine !== false, () => true);
