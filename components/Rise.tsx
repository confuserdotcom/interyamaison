"use client";

import { Fragment, useEffect, useRef } from "react";

/** A heading whose words rise into place, one after the other, when it scrolls into view. */
export function Rise({ text, as: Tag = "h2", className }: { text: string; as?: "h1" | "h2" | "h3"; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { el.classList.add("risen"); io.disconnect(); } },
      { rootMargin: "0px 0px -12% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={`rise ${className ?? ""}`} aria-label={text}>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="rise-w" aria-hidden="true">
            <span style={{ transitionDelay: `${i * 70}ms` }}>{w}</span>
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}
