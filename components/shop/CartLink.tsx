"use client";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { cartCount, useCart } from "./cart";

/** the order in the header, with how many pieces it holds */
export function CartLink({ href, label }: { href: string; label: string }) {
  const n = cartCount(useCart());
  return (
    <Link className="cart-link" href={href} aria-label={`${label} (${n})`}>
      <ShoppingBag data-cart-icon aria-hidden="true" strokeWidth={1.25} />
      <span className="cart-label">{label}</span>
      <span className="cart-n" data-empty={n === 0 || undefined}>{n}</span>
    </Link>
  );
}
