"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { MotionList } from "../MotionList";

export type ViewCardItem = {
  id: string;
  href: string;
  title: string;
  /** the photo leads (a piece, a wall); without one the card shows the title's first letter */
  image?: { src: string; alt: string };
  /** one line under the title: city, phone */
  meta?: ReactNode;
  /** a badge or an amount, at the card's bottom */
  footer?: ReactNode;
};

/**
 * The cards layout: photo first, for pages where the picture says more than the row
 * (products, orders with their piece). One per row on a phone, up to four on a desk.
 * The card is one link and one tab stop; j / k move between cards like rows.
 */
export function ViewCards({ items, label }: { items: readonly ViewCardItem[]; label: string }) {
  return (
    <div data-list data-view-cards aria-label={label} role="region">
      <MotionList className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((it) => (
          <article
            key={it.id}
            className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-container)] border border-[var(--color-border)] bg-[var(--color-background-card)] transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:shadow-[var(--shadow-med)] has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-[var(--color-accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            data-view-card={it.id}
          >
            <div className="aspect-[4/3] overflow-hidden bg-[var(--color-background-muted)]">
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- admin thumbnails come from Storage with their own sizes
                <img src={it.image.src} alt={it.image.alt} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none" />
              ) : (
                <div aria-hidden="true" className="grid size-full place-items-center text-4xl font-semibold text-[var(--color-text-secondary)]">
                  {it.title.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-1 p-3">
              <h3 className="text-sm font-semibold">
                <Link href={it.href} className="dt-main outline-none after:absolute after:inset-0 after:content-['']">
                  {it.title}
                </Link>
              </h3>
              {it.meta && <p className="text-sm text-[var(--color-text-secondary)]">{it.meta}</p>}
              {it.footer && <div className="mt-auto pt-2">{it.footer}</div>}
            </div>
          </article>
        ))}
      </MotionList>
    </div>
  );
}
