"use client";
import type { ComponentProps, ReactNode } from "react";
import {
  Menu as UMenu,
  MenuContent as UContent,
  MenuGroup,
  MenuGroupLabel as UGroupLabel,
  MenuCheckboxItem as UCheckboxItem,
  MenuItem as UItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem as URadioItem,
  MenuSeparator as USeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { Check } from "lucide-react";
import { cn } from "@/lib/admin/cn";

/*
 * The admin's menu (ADR 0005): UI SDK does focus, typeahead, arrows, Esc, and the sheet on a
 * phone; this file only gives it Interya's look. Every item is at least 44 px high on a phone.
 */

/** popover on a desk, a sheet from the bottom on a small touch screen, near the thumb */
export function Menu(props: ComponentProps<typeof UMenu>) {
  return <UMenu presentation="auto" {...props} />;
}

export { MenuGroup, MenuRadioGroup, MenuTrigger };

export function MenuContent({ className, ...props }: ComponentProps<typeof UContent>) {
  return (
    <UContent
      sideOffset={6}
      className={cn(
        "z-50 m-0 min-w-56 overflow-y-auto overscroll-contain rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-popover)] p-1 text-sm text-[var(--color-text-primary)] shadow-[var(--shadow-med)] outline-none",
        "max-h-[var(--available-height)]",
        // opens with a short fade and scale from where it was pressed; none under reduced motion
        "origin-[var(--transform-origin)] transition-[opacity,scale,translate] duration-150 ease-[cubic-bezier(0.2,0,0,1)] starting:scale-[0.97] starting:opacity-0 motion-reduce:transition-none",
        // the phone sheet: full width, flat bottom, room for the home bar
        "data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:p-2 data-[presentation=sheet]:pb-[max(0.5rem,env(safe-area-inset-bottom))] data-[presentation=sheet]:starting:translate-y-4 data-[presentation=sheet]:starting:scale-100",
        className,
      )}
      {...props}
    />
  );
}

const item =
  "relative flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[var(--radius-element)] px-2.5 outline-none select-none md:min-h-9 data-[highlighted]:bg-[var(--color-overlay-hover)] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:shrink-0 [&_svg]:text-[var(--color-icon-secondary)]";

export function MenuItem({ className, destructive, ...props }: ComponentProps<typeof UItem>) {
  return (
    <UItem
      destructive={destructive}
      className={cn(item, destructive && "text-[var(--color-text-error)] [&_svg]:text-[var(--color-icon-error)]", className)}
      {...props}
    />
  );
}

/** a choice in a group (theme): the check shows on the chosen one */
export function MenuRadioItem({ className, children, ...props }: Omit<ComponentProps<typeof URadioItem>, "children"> & { children?: ReactNode }) {
  return (
    <URadioItem className={cn(item, "pr-8", className)} {...props}>
      {children}
      <MenuItemIndicator className="absolute right-2.5 inline-flex">
        <Check aria-hidden="true" size={16} strokeWidth={2} />
      </MenuItemIndicator>
    </URadioItem>
  );
}

/** one of several choices that can all be on (filter values): the check shows on each chosen one */
export function MenuCheckboxItem({ className, children, ...props }: Omit<ComponentProps<typeof UCheckboxItem>, "children"> & { children?: ReactNode }) {
  return (
    <UCheckboxItem className={cn(item, "pr-8", className)} {...props}>
      {children}
      <MenuItemIndicator className="absolute right-2.5 inline-flex">
        <Check aria-hidden="true" size={16} strokeWidth={2} />
      </MenuItemIndicator>
    </UCheckboxItem>
  );
}

export function MenuGroupLabel({ className, ...props }: ComponentProps<typeof UGroupLabel>) {
  return <UGroupLabel className={cn("px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--color-text-secondary)]", className)} {...props} />;
}

export function MenuSeparator({ className, ...props }: ComponentProps<typeof USeparator>) {
  return <USeparator className={cn("-mx-1 my-1 h-px bg-[var(--color-border)]", className)} {...props} />;
}
