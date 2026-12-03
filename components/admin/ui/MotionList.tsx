"use client";

import { Children, isValidElement, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * A list whose rows rise in one after another, and whose removed rows fold away instead of
 * vanishing, so the eye follows what changed (motion spec in the redesign spec).
 * Every child needs a stable `key` (the record id). Reduced motion: no movement at all.
 */
const STEP = 0.02; // 20 ms between rows
const CAP = 8; // rows past the 8th arrive with the 8th: a long list never waits on its tail

export function MotionList({ children, as = "ul", className }: { children: ReactNode; as?: "ul" | "ol" | "div"; className?: string }) {
  const reduced = useReducedMotion();
  const Tag = as;
  const ItemTag = as === "div" ? motion.div : motion.li;
  return (
    <Tag className={className}>
      <AnimatePresence initial={!reduced}>
        {Children.toArray(children).map((child, i) => {
          if (!isValidElement(child)) return null;
          return reduced ? (
            <ItemTag key={child.key}>{child}</ItemTag>
          ) : (
            <ItemTag
              key={child.key}
              layout="position"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.15, delay: Math.min(i, CAP) * STEP } }}
              exit={{ opacity: 0, height: 0, transition: { duration: 0.15 } }}
            >
              {child}
            </ItemTag>
          );
        })}
      </AnimatePresence>
    </Tag>
  );
}
