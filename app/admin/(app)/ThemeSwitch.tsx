"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useId } from "react";
import type { Theme } from "@/lib/admin/theme";
import { useThemeChoice } from "../Providers";

export const THEME_CHOICES: { v: Theme; label: string; en: string; I: typeof Sun }[] = [
  { v: "system", label: "Auto", en: "Auto", I: Monitor },
  { v: "light", label: "Clair", en: "Light", I: Sun },
  { v: "dark", label: "Sombre", en: "Dark", I: Moon },
];

/** follow the system, or force light or dark; on the Plus page (the desk has it in the user menu) */
export function ThemeSwitch() {
  const { theme, setTheme } = useThemeChoice();
  const name = useId();
  return (
    <fieldset className="theme-switch" data-theme-switch="menu">
      <legend className="sr-only">Thème</legend>
      {THEME_CHOICES.map(({ v, label, I }) => (
        <label key={v} title={label}>
          <input type="radio" name={name} value={v} checked={theme === v} onChange={() => setTheme(v)} data-theme-choice={v} />
          <I aria-hidden="true" strokeWidth={1.75} />
          <span className="theme-label">{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
