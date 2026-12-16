"use client";
import { useT } from "@/app/admin/Providers";
import { Monitor, Moon, Sun } from "lucide-react";
import { Segmented } from "@/components/admin/ui/segmented";
import type { Theme } from "@/lib/admin/theme";
import { useThemeChoice } from "../Providers";

export const THEME_CHOICES: { v: Theme; label: string; en: string; I: typeof Sun }[] = [
  { v: "system", label: "Auto", en: "Auto", I: Monitor },
  { v: "light", label: "Clair", en: "Light", I: Sun },
  { v: "dark", label: "Sombre", en: "Dark", I: Moon },
];

/**
 * follow the system, or force light or dark; on the Plus page (the desk has it in the user
 * menu). A UI SDK segmented control (ADR 0005): arrows move the choice, the thumb slides,
 * and the agent bridge sees it as "Thème".
 */
export function ThemeSwitch() {
  const t = useT();
  const { theme, setTheme } = useThemeChoice();
  return (
    <Segmented<Theme>
      label={t("Thème")}
      value={theme}
      onValueChange={setTheme}
      className="w-full md:w-auto"
      data-theme-switch="menu"
      options={THEME_CHOICES.map(({ v, label, I }) => ({
        value: v,
        label,
        icon: <I aria-hidden="true" strokeWidth={1.75} size={16} />,
        attrs: { "data-theme-choice": v },
      }))}
    />
  );
}
