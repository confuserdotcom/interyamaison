// @vitest-environment jsdom
// CON-274: a press during the page cross-fade ends the fade and reaches the new page.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPressThrough } from "./fadePress";

type Fade = { skipTransition(): void; finished: Promise<unknown> };
type Doc = Document & { activeViewTransition?: Fade | null };
const doc = document as Doc;
let stop: () => void;
let under: Element | null;

const press = (target: EventTarget) => {
  target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 10, clientY: 10 }));
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 10, clientY: 10 }));
};

/** a fade that, like the browser's, still covers the page (hits <html>) until it has finished */
function fade(target: () => Element | null) {
  let end!: () => void;
  const finished = new Promise<void>((r) => { end = r; });
  const f: Fade & { skipTransition: ReturnType<typeof vi.fn> } = {
    finished,
    skipTransition: vi.fn(() => { setTimeout(() => { doc.activeViewTransition = null; under = target(); end(); }); }),
  };
  under = document.documentElement;
  doc.activeViewTransition = f;
  return f;
}
const settle = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  document.body.innerHTML = `<input name="name"><button type="button">Envoyer</button>`;
  under = null;
  doc.elementFromPoint = () => under;
  stop = installPressThrough(doc);
});
afterEach(() => { stop(); doc.activeViewTransition = null; });

describe("installPressThrough", () => {
  it("ends the fade on the first press, then focuses the field under the pointer", async () => {
    const input = document.querySelector("input")!;
    const f = fade(() => input);
    press(document.documentElement);
    expect(f.skipTransition).toHaveBeenCalledOnce();
    await settle();
    expect(document.activeElement).toBe(input);
  });

  it("clicks the button under the pointer, once the fade is gone", async () => {
    const button = document.querySelector("button")!;
    const onClick = vi.fn();
    button.addEventListener("click", onClick);
    fade(() => button);
    press(document.documentElement);
    expect(onClick).not.toHaveBeenCalled();
    await settle();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does nothing when no fade is running", async () => {
    const button = document.querySelector("button")!;
    const onClick = vi.fn();
    button.addEventListener("click", onClick);
    under = button;
    press(document.documentElement);
    await settle();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("leaves a press that reached a real element alone", async () => {
    const button = document.querySelector("button")!;
    const onClick = vi.fn();
    button.addEventListener("click", onClick);
    const f = fade(() => button);
    press(button);
    await settle();
    expect(f.skipTransition).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledOnce();
  });
});
