"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The catalogue filters. On a wide screen they sit in the page; on a phone they
 * fold behind one "Filters" button and open as a sheet from the bottom, so the
 * pieces come straight after the category tabs. The chips are links: picking one
 * reloads the list behind the sheet, and the sheet stays open to pick another.
 */
export function FilterSheet({ label, active, done, close, children }: {
  label: string;
  /** how many filters are on, shown on the button */
  active: number;
  /** the button that closes the sheet, e.g. "See 4 pieces" */
  done: string;
  close: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const hide = () => ref.current?.close();

  // a phone turned to a wide screen: the filters go back into the page
  useEffect(() => {
    const mq = matchMedia("(min-width: 601px)");
    const on = () => { if (mq.matches) hide(); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return (
    <>
      <button type="button" className="btn btn--secondary fsheet-open" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {active > 0 ? `${label} · ${active}` : label}
      </button>
      <dialog
        ref={ref}
        className="fsheet"
        aria-label={label}
        onClick={(e) => { if (e.target === e.currentTarget) hide(); }}
      >
        <div className="fsheet-head">
          <p className="tag">{label}</p>
          <button type="button" className="fsheet-x" onClick={hide} aria-label={close}>×</button>
        </div>
        <div className="fsheet-body">{children}</div>
        <div className="fsheet-foot">
          <button type="button" className="btn btn--primary" onClick={hide}>{done}</button>
        </div>
      </dialog>
    </>
  );
}
