import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href = "/admin/stock", label = "Stock" }: { href?: string; label?: string }) {
  return <Link className="back" href={href}><ChevronLeft aria-hidden="true" strokeWidth={1.75} />{label}</Link>;
}
