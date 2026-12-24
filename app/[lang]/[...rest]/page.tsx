import { notFound } from "next/navigation";

/** Every deeper address no page answers, so the not-found page beside the layout speaks its language (CON-446). */
export default function Rest() {
  notFound();
}
