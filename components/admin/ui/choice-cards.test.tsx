// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { type CardChoice, ChoiceCards } from "./choice-cards";

const CHOICES: CardChoice[] = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
];

describe("ChoiceCards", () => {
  test("one card per choice, each at least 44 px tall on a phone", () => {
    render(<ChoiceCards name="kind" choices={CHOICES} />);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(3);
    // the card look is what keeps the dot and the words on one line and the target 44 px tall
    for (const r of radios) {
      expect(r.closest("label")).toHaveClass("min-h-11");
    }
  });

  test("a hint sits on its own line under the label, and a card without one stays a single line", () => {
    render(<ChoiceCards name="kind" choices={[{ value: "a", label: "Alpha", hint: "Ce que voit l'atelier" }, CHOICES[1]]} />);
    const hinted = screen.getByRole("radio", { name: /Alpha/ })!.closest("label")!;
    expect(hinted).toHaveClass("flex-col");
    expect(hinted.querySelector("span")!.nextElementSibling).toHaveTextContent("Ce que voit l'atelier");
    const plain = screen.getByRole("radio", { name: "Beta" })!.closest("label")!;
    expect(plain).not.toHaveClass("flex-col");
    expect(plain).not.toHaveTextContent("Ce que voit l'atelier");
  });

  test("without value or onChange, a click picks the card (the form submit carries it)", async () => {
    render(<form><ChoiceCards name="kind" choices={CHOICES} /></form>);
    await userEvent.click(screen.getByRole("radio", { name: "Beta" }));
    expect(screen.getByRole("radio", { name: "Beta" })).toBeChecked();
    expect(new FormData(screen.getByRole("radio", { name: "Beta" }).closest("form")!).get("kind")).toBe("b");
  });

  test("a value without onChange is the starting choice, and a click still changes it (CON-189)", async () => {
    render(<form><ChoiceCards name="kind" choices={CHOICES} value="a" /></form>);
    expect(screen.getByRole("radio", { name: "Alpha" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Gamma" }));
    expect(screen.getByRole("radio", { name: "Gamma" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Alpha" })).not.toBeChecked();
  });

  test("picking a card reports its value; the checked card follows", async () => {
    const onChange = vi.fn();
    function Controlled() {
      const [v, setV] = useState("");
      return <ChoiceCards name="kind" choices={CHOICES} value={v} onChange={(x) => { setV(x); onChange(x); }} />;
    }
    render(<Controlled />);
    await userEvent.setup().click(screen.getByText("Beta"));
    expect(onChange).toHaveBeenCalledWith("b");
    expect((screen.getByLabelText("Beta") as HTMLInputElement).checked).toBe(true);
  });

  test("arrow keys move through the group without a listener of our own", async () => {
    function Controlled() {
      const [v, setV] = useState("a");
      return <ChoiceCards name="kind" choices={CHOICES} value={v} onChange={setV} />;
    }
    render(<Controlled />);
    const first = screen.getByLabelText("Alpha") as HTMLInputElement;
    first.focus();
    await userEvent.setup().keyboard("{ArrowRight}");
    expect((screen.getByLabelText("Beta") as HTMLInputElement).checked).toBe(true);
    await userEvent.setup().keyboard("{ArrowDown}");
    expect((screen.getByLabelText("Gamma") as HTMLInputElement).checked).toBe(true);
  });

  test("a card the user never touches is not sent, exactly as before", async () => {
    const submitted: string[] = [];
    function Form() {
      const [v, setV] = useState("");
      return (
        <form onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          submitted.push(fd.has("kind") ? "sent:" + String(fd.get("kind")) : "absent");
        }}>
          <ChoiceCards name="kind" choices={CHOICES} value={v} onChange={setV} />
          <button type="submit">ok</button>
        </form>
      );
    }
    render(<Form />);
    document.querySelector("form")!.requestSubmit();
    expect(submitted).toEqual(["absent"]);
    await userEvent.setup().click(screen.getByText("Gamma"));
    document.querySelector("form")!.requestSubmit();
    expect(submitted).toEqual(["absent", "sent:c"]);
  });

  test("per-input hooks land on the right radio only, and label names the group", () => {
    render(<ChoiceCards name="kind" label="Où en est le dossier ?" choices={CHOICES} perInput={{ a: { "data-case-status-pick": "a" } }} />);
    expect(screen.getByRole("radiogroup", { name: "Où en est le dossier ?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Alpha")).toHaveAttribute("data-case-status-pick", "a");
    expect(screen.getByLabelText("Beta")).not.toHaveAttribute("data-case-status-pick");
  });
});