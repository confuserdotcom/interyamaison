"use client";
import { Heart } from "lucide-react";
import Link from "@/components/site/Link";
import { useFavs } from "./favStore";

/** « Mes favoris » in the header, once there is one (CON-389): no empty icon for most visitors. The footer always links there. */
export function FavLink({ href, label }: { href: string; label: string }) {
  const n = useFavs().length;
  if (!n) return null;
  return (
    <Link className="cart-link fav-link" href={href} aria-label={`${label} (${n})`} data-fav-link>
      <Heart aria-hidden="true" strokeWidth={1.25} />
      <span className="cart-n">{n}</span>
    </Link>
  );
}
