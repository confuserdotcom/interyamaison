import type { Metadata } from "next";
import { notFound } from "next/navigation";

// said here too: Next takes the not-found page's own title only when the metadata is what is not found
export function generateMetadata(): Metadata {
  notFound();
}

/** Every deeper address no page answers, so the not-found page beside the layout speaks its language (CON-446). */
export default function Rest() {
  notFound();
}
