"use client";
import Link from "@/components/site/Link";
import { cartCount, useCart } from "./cart";

/** the order in the header, with how many pieces it holds */
export function CartLink({ href, label }: { href: string; label: string }) {
  const n = cartCount(useCart());
  return (
    <Link className="cart-link" href={href} aria-label={`${label} (${n})`}>
      <svg data-cart-icon aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
      <span className="cart-label">{label}</span>
      <span className="cart-n" data-empty={n === 0 || undefined}>{n}</span>
    </Link>
  );
}
