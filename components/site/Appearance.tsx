"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import type { Locale } from "@/lib/locales";

const readDark = () => document.documentElement.dataset.appearance === "dark";
const daylight = () => false;
function subscribe(update: () => void) {
  window.addEventListener("interya:appearance", update);
  return () => window.removeEventListener("interya:appearance", update);
}

function useDark() {
  return useSyncExternalStore(subscribe, readDark, daylight);
}

// React replaces the html attributes when the locale layout mounts again.
let preference: "light" | "dark" | undefined;
function apply(mode: "light" | "dark") {
  preference = mode;
  if (readDark() === (mode === "dark")) return;
  document.documentElement.dataset.appearance = mode;
  window.dispatchEvent(new Event("interya:appearance"));
}

function toggle() {
  const mode = readDark() ? "light" : "dark";
  apply(mode);
  try { localStorage.setItem("interya.appearance", mode); } catch { /* Private browsing can block storage. */ }
}

export function Appearance({ lang }: { lang: Locale }) {
  const button = useRef<HTMLButtonElement>(null);
  useEarlyTaps(button);
  const dark = useDark();
  useLayoutEffect(() => {
    if (!preference) {
      try { preference = localStorage.getItem("interya.appearance") === "dark" ? "dark" : "light"; }
      catch { preference = readDark() ? "dark" : "light"; }
    }
    apply(preference);
  }, [lang]);
  const label = lang === "fr" ? (dark ? "Passer au mode clair" : "Passer au mode sombre") : (dark ? "Switch to light mode" : "Switch to dark mode");
  useEffect(() => {
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (bar) bar.content = readDark() ? "#1c1410" : "#eeebe6";
  }, [dark]);

  return (
    <button type="button" className="appearance" data-early="" ref={button} onClick={toggle} title={label} aria-label={label}>
      <Moon aria-hidden="true" /><Sun aria-hidden="true" />
    </button>
  );
}
