"use client";
import type { ReactNode } from "react";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { cn } from "@/lib/admin/cn";

/**
 * One choice out of a few, drawn as buttons with a thumb that slides to the choice
 * (ADR 0005). Behaviour, keyboard (arrows, Home, End) and the hidden radios come from
 * UI SDK; the look is Astryx's tokens. The agent bridge sees it by its `label`.
 */
export function Segmented<T extends string>({
  label,
  value,
  onValueChange,
  options,
  size = "md",
  className,
  ...rest
}: {
  label: string;
  value: T;
  onValueChange: (v: T) => void;
  /** `attrs`: extra data-* hooks on the item, so e2e selectors survive a swap to this kit */
  options: { value: T; label: string; icon?: ReactNode; hideLabel?: boolean; attrs?: Record<`data-${string}`, string> }[];
  size?: "sm" | "md";
  className?: string;
} & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <SegmentedControl<T>
      aria-label={label}
      value={value}
      onValueChange={(v) => { if (v) onValueChange(v); }}
      className={cn(
        "relative isolate inline-flex gap-0.5 rounded-[var(--radius-element)] border border-[var(--color-border)] bg-[var(--color-background-muted)] p-0.5",
        className,
      )}
      {...rest}
    >
      {/* the thumb: its box comes from UI SDK's --segmented-control-indicator-* variables;
          the transition makes it slide (none under reduced motion, see astryx.css) */}
      <SegmentedControlIndicator
        className="absolute top-[var(--segmented-control-indicator-top)] left-[var(--segmented-control-indicator-left)] h-[var(--segmented-control-indicator-height)] w-[var(--segmented-control-indicator-width)] rounded-[calc(var(--radius-element)-2px)] bg-[var(--color-background-card)] shadow-[var(--shadow-low)] transition-[left,width] duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none"
      />
      {options.map((o) => (
        <SegmentedControlItem
          key={o.value}
          value={o.value}
          aria-label={o.hideLabel ? o.label : undefined}
          title={o.hideLabel ? o.label : undefined}
          className={cn(
            "relative z-10 inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[calc(var(--radius-element)-2px)] px-3 text-sm font-medium whitespace-nowrap text-[var(--color-text-secondary)] transition-colors select-none",
            "hover:text-[var(--color-text-primary)] data-[checked]:text-[var(--color-text-primary)]",
            "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[var(--color-accent)]",
            // 44 px on a phone (AGENTS.md), denser on a desk
            size === "sm" ? "min-h-11 md:min-h-7" : "min-h-11 md:min-h-8",
          )}
          data-segment={o.value}
          {...o.attrs}
        >
          {o.icon}
          {!o.hideLabel && <span>{o.label}</span>}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
