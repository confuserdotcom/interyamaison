// @vitest-environment jsdom
import { act, useActionState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { backToForm, keepTyped } from "./forms";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Payment({ keep }: { keep: boolean }) {
  const [error, save] = useActionState(async () => "refused", "");
  return (
    <form action={save} onReset={keep ? keepTyped : undefined}>
      <input type="hidden" name="id" value="1" />
      <input type="radio" name="kind" />
      <input name="note" />
      <select name="method" defaultValue="cash"><option value="cash">Espèces</option><option value="cheque">Chèque</option></select>
      <p>{error}</p>
      <button>Noter</button>
    </form>
  );
}

let close = () => {};
afterEach(() => close());

async function refused(keep: boolean) {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  close = () => { act(() => root.unmount()); box.remove(); };
  await act(async () => root.render(<Payment keep={keep} />));
  const note = box.querySelector<HTMLInputElement>("[name=note]")!, method = box.querySelector("select")!;
  note.value = "chèque 884412";
  method.value = "cheque";
  await act(async () => box.querySelector("form")!.requestSubmit());
  expect(box.querySelector("p")!.textContent).toBe("refused");
  return [method.value, note.value];
}

it("keeps the cheque and its number after a refusal", async () => {
  expect(await refused(true)).toEqual(["cheque", "chèque 884412"]);
});

it("React on its own would empty the form: the reason keepTyped exists", async () => {
  expect(await refused(false)).toEqual(["cash", ""]);
});

it("goes back to the first field that takes typing", async () => {
  await refused(true);
  backToForm("form");
  expect(document.activeElement?.getAttribute("name")).toBe("note");
});
