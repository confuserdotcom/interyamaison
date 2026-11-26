import type { CSSProperties, ReactNode } from "react";
import { em } from "@/components/home/em";

type Props = {
  /** each entry is one masked line; a *starred* word is set in brass */
  lines: string[];
  eyebrow?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  tone?: "dark" | "light";
  align?: "start" | "center";
  className?: string;
};

/**
 * Every section title on the site: a small eyebrow, the display serif in uppercase lines
 * that rise out of their masks, and the neon tube line that draws and lights under it.
 * Readable without scripts: the hidden state only applies under html.js (galerie.css).
 */
export function Title({ lines, eyebrow, as: H = "h2", id, tone = "dark", align = "start", className }: Props) {
  const cls = ["title", tone === "light" && "title--light", align === "center" && "title--center", className].filter(Boolean).join(" ");
  return (
    <div className={cls} data-reveal="lines">
      {eyebrow && <span className="tag">{eyebrow}</span>}
      <H id={id} className="title-h">
        {lines.map((line, i) => (
          <span key={i} className="t-line"><span style={{ "--i": i } as CSSProperties}>{em(line)}</span></span>
        ))}
      </H>
      <svg className="neon-line" viewBox="0 0 160 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M1 3 H150 Q157 3 157 0.8" pathLength={1} />
      </svg>
    </div>
  );
}
