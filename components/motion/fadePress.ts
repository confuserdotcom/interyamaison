type Fade = { skipTransition(): void; finished: Promise<unknown> };
type Doc = Document & { activeViewTransition?: Fade | null };

/**
 * A press during the page cross-fade is not lost (CON-274). While a view transition runs, the
 * browser hit-tests the fading picture of the page, so a press lands on <html>. The first press
 * ends the fade at once; its click is then handed, once the fade is gone, to what sits under the
 * pointer on the new page (a field is focused, anything else is clicked). A press that already
 * reached a real element is left alone. Returns a function that removes the listeners.
 */
export function installPressThrough(doc: Doc = document): () => void {
  let fade: Fade | null = null;
  const down = (e: PointerEvent) => {
    const vt = doc.activeViewTransition;
    if (!vt || e.target !== doc.documentElement) return;
    fade = vt;
    vt.skipTransition();
  };
  const click = (e: MouseEvent) => {
    const vt = fade;
    fade = null;
    if (!vt || e.target !== doc.documentElement) return;
    e.stopPropagation();
    const { clientX: x, clientY: y } = e;
    const forward = () => {
      const el = doc.elementFromPoint(x, y);
      if (!(el instanceof HTMLElement) || el === doc.documentElement || el === doc.body) return;
      if (el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select")) el.focus();
      else el.click();
    };
    // skipTransition takes the fading picture away on the next frame: until then it still covers the page
    vt.finished.then(forward, forward);
  };
  doc.addEventListener("pointerdown", down, true);
  doc.addEventListener("click", click, true);
  return () => {
    doc.removeEventListener("pointerdown", down, true);
    doc.removeEventListener("click", click, true);
  };
}
