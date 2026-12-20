"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Dialog } from "@astryxdesign/core/Dialog";
import { Heading } from "@astryxdesign/core/Heading";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { play } from "@/lib/admin/sound";

/** Same breakpoint as Tailwind `sm`: under it the atelier is on a phone. */
const PHONE = "(max-width: 639px)";

/**
 * A focused task over the page (record a payment, plan a delivery). Slides up from the
 * bottom on a phone, where the thumb is; a centred dialog on a desktop (principle 6).
 * Use `purpose="form"` whenever it holds inputs, so a stray tap does not throw them away.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  footer,
  purpose = "info",
  width = 480,
  maxHeight,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  /** the action buttons, primary last */
  footer?: ReactNode;
  purpose?: "info" | "form" | "required";
  width?: number;
  /** a desktop sheet's tallest size; leave it to the dialog's own unless the content needs the room */
  maxHeight?: string;
}) {
  const phone = useMediaQuery(PHONE, false);
  // a soft note up as it opens, down as it closes (CON-348); not on the first render: a sheet
  // that opens with the page was not opened by the person
  const was = useRef(open);
  useEffect(() => {
    if (was.current === open) return;
    was.current = open;
    play(open ? "open" : "close");
  }, [open]);
  const body = (
    <div className="flex flex-col gap-4">
      <Heading level={2}>{title}</Heading>
      {children}
      {footer && <div className="flex flex-wrap justify-end gap-2 pt-2">{footer}</div>}
    </div>
  );
  return phone ? (
    <BottomSheet isOpen={open} onOpenChange={onOpenChange} label={title} purpose={purpose} height={purpose === "info" ? "hug" : "tall"}>
      {body}
    </BottomSheet>
  ) : (
    // the title names the dialog for a screen reader (BottomSheet gets it as `label`); without it
    // a desktop sheet was announced as just "dialog" (CON-50)
    <Dialog isOpen={open} onOpenChange={onOpenChange} purpose={purpose} width={width} maxHeight={maxHeight} aria-label={title}>
      {body}
    </Dialog>
  );
}
