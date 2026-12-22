import Link from "@/components/site/Link";
import type { MouseEventHandler, ReactNode } from "react";

type Props = {
  href?: string;
  type?: "button" | "submit";
  variant?: "primary" | "secondary" | "text";
  magnetic?: boolean;
  onClick?: MouseEventHandler<HTMLElement>;
  className?: string;
  children: ReactNode;
  target?: string;
  rel?: string;
  /** a full page load, not a client navigation (the configurator reads its link from the address bar on load) */
  plain?: boolean;
};

/** The one button: the site Link (next/link, prefetch fitted to the connection) for internal paths, <a> for everything else, <button> without an href. */
export function Btn({ href, type = "button", variant = "primary", magnetic, onClick, className = "", children, target, rel, plain }: Props) {
  const cls = `${variant === "text" ? "link link--tap" : `btn btn--${variant}`} ${className}`.trim();
  const magnet = magnetic ? { "data-magnetic": "" } : {};
  if (href === undefined) {
    return <button type={type} className={cls} onClick={onClick} {...magnet}>{children}</button>;
  }
  if (href.startsWith("/") && !plain) {
    return <Link href={href} className={cls} onClick={onClick} {...magnet}>{children}</Link>;
  }
  return <a href={href} className={cls} onClick={onClick} target={target} rel={rel ?? (target === "_blank" ? "noopener" : undefined)} {...magnet}>{children}</a>;
}
