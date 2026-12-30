import { eveningPhoto, galleryLighting, lampsOf } from "@/lib/shop/evening";
import Image from "next/image";
import { preload } from "react-dom";
import { mainImgProps } from "@/lib/arrivalPhoto";
import { skipOptimizer } from "@/lib/imageSrc";
import COLOURS from "@/lib/photoColours.json";

type Props = {
  src: string;
  alt: string;
  w: number;
  h: number;
  sizes: string;
  shape?: "rect" | "arch" | "pebble";
  reveal?: boolean;
  /** above the fold: preload and fetch with high priority (next/image `preload` since Next 16) */
  priority?: boolean;
  className?: string;
  lighting?: string;
  /** the picture's average colour (#rrggbb, set at import): painted under it while it loads, so a swap never flashes.
   *  Pictures shipped in public/ get theirs from lib/photoColours.json (scripts/photos/colours.mjs, CON-365). */
  bg?: string;
};

/** The one image: next/image with a reserved box (aspect-ratio from w/h), so nothing jumps. */
export function Pic({ src, alt, w, h, sizes, shape = "rect", reveal, priority, className = "", lighting, bg }: Props) {
  const evening = eveningPhoto(src);
  if (evening) {
    src = evening.src;
    bg = undefined;
  }
  // Category covers, cart lines and recently seen items share the catalogue lighting.
  if (!evening && !lighting && src.startsWith("/catalog/pieces/")) lighting = galleryLighting(src);
  bg ??= (COLOURS as Record<string, string>)[src];
  const lamps = lighting === "piece" ? lampsOf(src) : undefined;
  const cls = ["pic", shape !== "rect" && `shape-${shape}`, className].filter(Boolean).join(" ");
  return (
    <span
      className={cls}
      data-evening={evening?.mask ?? lighting}
      data-lamps={lamps ? "" : undefined}
      data-neutral={evening?.neutral || (lighting && /-neutral(-|\.)/.test(src)) ? "" : undefined}
      style={{ "--r": `${w} / ${h}`, ...(bg ? { backgroundColor: bg } : {}), ...(lamps ? { "--lamps": `url("${lamps}")` } : {}) } as React.CSSProperties}
      data-reveal={reveal ? "" : undefined}
    >
      {priority ? <MainImg src={src} alt={alt} w={w} h={h} sizes={sizes} /> : <Image
        suppressHydrationWarning // picIn can set data-in before hydration
        src={src}
        alt={alt}
        width={w}
        height={h}
        sizes={sizes}
        quality={78}
        preload={priority}
        fetchPriority={priority ? "high" : undefined}
        // SVG and hosts outside next.config remotePatterns (Admin accepts any https URL) bypass the optimizer
        unoptimized={skipOptimizer(src)}
      />}
      {(evening || lighting) && <span className="evening-shade" aria-hidden="true" />}
    </span>
  );
}

/**
 * The page's main photo, as a plain <img> with next/image's sizes and formats. next/image always
 * attaches an onLoad handler, and React only holds a page change for images without one: with a
 * plain <img>, React waits for this photo before swapping pages (up to about 800 ms when it expects
 * it soon, 50 ms when it does not), so the fade shows it instead of an empty banner (CON-364).
 * preload() keeps the high-priority preload in the head on a first load, as next/image's `preload` did.
 * The props come from mainImgProps, which the early fetch on touch or hover uses too (CON-366): the
 * same address and srcset, so the photo downloads once.
 */
function MainImg({ src, alt, w, h, sizes }: { src: string; alt: string; w: number; h: number; sizes: string }) {
  const props = mainImgProps({ src, w, h, sizes }, alt);
  preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority: "high" });
  // eslint-disable-next-line @next/next/no-img-element -- next/image's props, without its onLoad (see above)
  return <img suppressHydrationWarning {...props} alt={alt} />;
}
