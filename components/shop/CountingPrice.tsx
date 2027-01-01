"use client";
import type { ComponentProps } from "react";
import { usePriceCount } from "@/components/motion/usePriceCount";
import { Price } from "./Price";

/** A price whose number glides to its new value. On its own, so the glide redraws these few letters and not the form round them. */
export function CountingPrice({ to, ...price }: Omit<ComponentProps<typeof Price>, "shown"> & { /** the number to glide to */ to: number }) {
  const shown = usePriceCount(to);
  return <Price {...price} shown={price.unit ? shown : 0} />;
}
