"use client";

// "Voir sur mon mur" (CON-386, ADR 0036): the chosen mirror, at its real size, on the client's own
// wall, through the phone's camera. Android opens Google's Scene Viewer, an iPhone opens AR Quick
// Look; both are part of the phone, so nothing loads here until the tap, and the file is made for
// the size and finish chosen in the buy box. Anywhere else (a computer) there is no button at all.
import { ScanEye } from "lucide-react";
import { useEffect, useId, useSyncExternalStore } from "react";
import { capture } from "@/lib/analytics/send";
import { type ArWay, NO_AR, arFile, arWallOn, arWay, fallbackOf, quickLookHref, sceneViewerIntent } from "@/lib/ar/open";
import type { Locale } from "@/lib/site";

const WORDS = {
  fr: {
    open: "Voir sur mon mur",
    hint: "Ouvre l’appareil photo : le miroir à sa vraie taille, sur votre mur.",
    failed: "La réalité augmentée n’a pas pu s’ouvrir sur ce téléphone. Le studio 3D vous montre le miroir dans une pièce.",
  },
  en: {
    open: "See it on my wall",
    hint: "Opens the camera: the mirror at its real size, on your wall.",
    failed: "Augmented reality could not open on this phone. The 3D studio shows the mirror in a room.",
  },
} satisfies Record<Locale, Record<string, string>>;

// read at build time: off unless the deployment says on (lib/ar/open.ts arWallOn)
const ON = arWallOn(process.env.NEXT_PUBLIC_AR_WALL);

const still = () => () => {};
function readWay(): ArWay | "failed" {
  if (location.hash === `#${NO_AR}` || sessionStorage.getItem(NO_AR)) return "failed";
  return arWay(navigator.userAgent, document.createElement("a").relList.supports("ar"));
}

type Props = { studio: string; title: string; slug: string; lang: Locale };

export function ArButton({ studio, title, slug, lang }: Props) {
  const t = WORDS[lang];
  const hint = useId();
  // read in the browser only: the server, and the first paint, show no button
  const way = useSyncExternalStore(still, readWay, () => null);

  useEffect(() => {
    // Scene Viewer sent the phone back here: it has no AR. The mark stays for the visit, so no
    // mirror page offers a button that would fail again; the address loses its hash.
    if (!ON || location.hash !== `#${NO_AR}`) return;
    sessionStorage.setItem(NO_AR, "1");
    history.replaceState(history.state, "", location.href.split("#")[0]);
  }, []);

  if (!ON) return null;
  if (way === "failed") return <p className="buy-note ar-failed" role="status">{t.failed}</p>;
  if (!way) return null;

  const wall = new URLSearchParams(studio).get("m") !== "floor";
  const open = () => {
    capture({ name: "ar_open", props: { slug, way, wall } });
    if (way === "scene-viewer") {
      location.href = sceneViewerIntent({ file: new URL(arFile(studio, "glb"), location.origin).href, title, fallback: fallbackOf(location.href), wall });
      return;
    }
    // Quick Look opens straight into AR only from a link with rel="ar" around a picture
    const a = document.createElement("a");
    a.rel = "ar";
    a.href = quickLookHref(arFile(studio, "usdz"));
    a.appendChild(document.createElement("img"));
    a.click();
  };

  return (
    <>
      <button type="button" className="link ar-open" onClick={open} aria-describedby={hint}>
        <ScanEye aria-hidden="true" strokeWidth={1.25} /> {t.open}
      </button>
      <span id={hint} className="sr-only">{t.hint}</span>
    </>
  );
}
