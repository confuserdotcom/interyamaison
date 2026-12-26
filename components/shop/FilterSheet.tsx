"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";

/**
 * The catalogue filters. On a wide screen they sit in the page; on a phone they
 * fold behind one "Filters" button and open as a sheet from the bottom, so the
 * pieces come straight after the category tabs. Picking a chip rewrites the address and
 * filters the list behind the sheet in place (CatalogueBody, CON-356), and the sheet stays
 * open to pick another.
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
  const opener = useRef<HTMLButtonElement>(null);
  useEarlyTaps(opener);

  // on a wide screen the filters are a plain group in the page, not a dialog; a phone
  // turned to a wide screen closes the sheet and puts them back
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = matchMedia("(min-width: 601px)");
    const on = () => { setWide(mq.matches); if (mq.matches) hide(); };
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  return (
    <>
      {/* A direct filtered link sets the button text before hydration. */}
      <button suppressHydrationWarning ref={opener} data-early="filters" type="button" className="btn btn--secondary fsheet-open" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {active > 0 ? `${label} · ${active}` : label}
      </button>
      <dialog
        ref={ref}
        className="fsheet"
        role={wide ? "group" : undefined}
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
