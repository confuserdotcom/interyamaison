import type { CSSProperties, ReactNode } from "react";

type Props = {
  /** each entry is one masked line, written in sentence case */
  lines: string[];
  eyebrow?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  tone?: "dark" | "light";
  align?: "start" | "center";
  className?: string;
  /** the page's signature: the neon tube line under this title. One title per page has it (CON-372). */
  signature?: boolean;
};

/**
 * Every section title on the site: a small eyebrow, then the display serif in sentence case, in
 * lines that rise out of their masks. The neon tube line that draws and lights under a title is the
 * page's signature, so only the one title passed `signature` has it (owner's decision 2026-12-20,
 * CON-372; `pages.mjs` checks there is at most one per page).
 * Readable without scripts: the hidden state only applies under html.js (galerie.css).
 */
export function Title({ lines, eyebrow, as: H = "h2", id, tone = "dark", align = "start", className, signature = false }: Props) {
  const cls = ["title", tone === "light" && "title--light", align === "center" && "title--center", className].filter(Boolean).join(" ");
  return (
    <div className={cls} data-reveal="lines">
      {eyebrow && <span className="tag">{eyebrow}</span>}
      <H id={id} className="title-h">
        {lines.map((line, i) => (
          <span key={i} className="t-line"><span style={{ "--i": i } as CSSProperties}>{line}</span></span>
        ))}
      </H>
      {signature && (
        <svg className="neon-line" viewBox="0 0 160 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M1 3 H150 Q157 3 157 0.8" pathLength={1} />
        </svg>
      )}
    </div>
  );
}
