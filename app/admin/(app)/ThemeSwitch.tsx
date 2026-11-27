"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useId, useState } from "react";
import { type Theme, nextTheme, themeCookie } from "@/lib/admin/theme";

const CHOICES: { v: Theme; label: string; I: typeof Sun }[] = [
  { v: "system", label: "Auto", I: Monitor },
  { v: "light", label: "Clair", I: Sun },
  { v: "dark", label: "Sombre", I: Moon },
];

/** puts the choice on <html> now and in the cookie the root layout reads next time */
function applyTheme(t: Theme) {
  const html = document.documentElement;
  if (t === "system") html.removeAttribute("data-theme");
  else html.setAttribute("data-theme", t);
  document.cookie = themeCookie(t);
}

/** follow the system, or force light or dark; remembered in a cookie read by the admin root layout */
export function ThemeSwitch({ initial, where }: { initial: Theme; where: "desk" | "menu" }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const name = useId();
  const pick = (t: Theme) => {
    setTheme(t);
    applyTheme(t);
  };
  const cur = CHOICES.find((c) => c.v === theme)!;
  return (
    <>
    {where === "desk" && (
      // the 64px rail has room for one button: each press moves Auto, Clair, Sombre
      <button type="button" className="btn btn-quiet btn-small theme-cycle" onClick={() => pick(nextTheme(theme))} data-theme-cycle={theme}>
        <cur.I aria-hidden="true" strokeWidth={1.75} />
        <span className="nav-me-label">Thème : {cur.label}</span>
      </button>
    )}
    <fieldset className="theme-switch" data-theme-switch={where}>
      <legend className="sr-only">Thème</legend>
      {CHOICES.map(({ v, label, I }) => (
        <label key={v} title={label}>
          <input type="radio" name={name} value={v} checked={theme === v} onChange={() => pick(v)} data-theme-choice={v} />
          <I aria-hidden="true" strokeWidth={1.75} />
          <span className="theme-label">{label}</span>
        </label>
      ))}
    </fieldset>
    </>
  );
}
