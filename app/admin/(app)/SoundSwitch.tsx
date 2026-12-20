"use client";
import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useT } from "@/app/admin/Providers";
import { Segmented } from "@/components/admin/ui/segmented";
import { play, setSoundOn, soundOn, subscribeSound } from "@/lib/admin/sound";

export type SoundChoice = "on" | "off";

export const SOUND_CHOICES: { v: SoundChoice; label: string; en: string; I: typeof Volume2 }[] = [
  { v: "on", label: "Activés", en: "On", I: Volume2 },
  { v: "off", label: "Coupés", en: "Off", I: VolumeX },
];

/**
 * The sounds (CON-348), on or off for this device: the user menu on a desk, the Menu page on a
 * phone. Kept in localStorage, not the profile: the same person may want sound on the atelier's
 * computer and silence on their phone. Turning them on plays one, so the person hears the level.
 */
export function useSoundChoice(): [SoundChoice, (c: SoundChoice) => void] {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => true);
  const set = (c: SoundChoice) => {
    setSoundOn(c === "on");
    if (c === "on") play("toggle-on");
  };
  return [on ? "on" : "off", set];
}

/** the Menu page's switch, beside the theme */
export function SoundSwitch() {
  const t = useT();
  const [choice, setChoice] = useSoundChoice();
  return (
    <Segmented<SoundChoice>
      label={t("Sons")}
      value={choice}
      onValueChange={setChoice}
      className="w-full md:w-auto"
      data-sound-switch="menu"
      options={SOUND_CHOICES.map(({ v, I }) => ({
        value: v,
        // written out, so the i18n check sees both words used
        label: v === "on" ? t("Activés") : t("Coupés"),
        icon: <I aria-hidden="true" strokeWidth={1.75} size={16} />,
        attrs: { "data-sound-choice": v },
      }))}
    />
  );
}
