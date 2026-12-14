// @vitest-environment jsdom
import { checkPattern } from "@ui-sdk/core/testing";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";
import { FormSection, SaveBar } from "./FormSection";
import { NumberField } from "./NumberField";
import { SelectField } from "./SelectField";
import { SubNav } from "./SubNav";
import { toast, Toaster } from "./toast";

const OPTIONS = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }];

describe("NumberField", () => {
  test("label names the input, error describes it, steps with the keyboard", async () => {
    const onValueChange = vi.fn();
    render(<NumberField label="Délai" unit="jours" hint="En jours ouvrés." error="Trop court." defaultValue={3} min={1} max={10} onValueChange={onValueChange} />);
    const input = screen.getByRole("textbox", { name: "Délai" });
    expect(input).toHaveAccessibleDescription(/Trop court/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    await userEvent.setup().click(input);
    await userEvent.keyboard("{ArrowUp}");
    expect(onValueChange).toHaveBeenLastCalledWith(4, expect.anything());
  });
  test("steps by button, clamps to max, and submits a plain number", async () => {
    const submitted: string[] = [];
    render(
      <form onSubmit={(e) => { e.preventDefault(); submitted.push(String(new FormData(e.currentTarget).get("wait"))); }}>
        <NumberField label="Attente" name="wait" defaultValue={9} max={10} unit="%" />
        <button>ok</button>
      </form>,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Augmenter" }));
    await u.click(screen.getByRole("button", { name: "Augmenter" }));
    await u.click(screen.getByRole("button", { name: "ok" }));
    expect(submitted).toEqual(["10"]);
  });
  test("english words come from lang", () => {
    render(<NumberField label="Wait" lang="en" />);
    expect(screen.getByRole("button", { name: "Decrease" })).toBeInTheDocument();
  });
  test("no error means no aria-invalid", () => {
    render(<NumberField label="Délai" />);
    expect(screen.getByRole("textbox", { name: "Délai" })).not.toHaveAttribute("aria-invalid");
  });
});

describe("SelectField", () => {
  test("opens by keyboard, picks an option, follows the listbox pattern, submits its value", async () => {
    const submitted: string[] = [];
    render(
      <form onSubmit={(e) => { e.preventDefault(); submitted.push(String(new FormData(e.currentTarget).get("kind"))); }}>
        <SelectField label="Type" name="kind" options={OPTIONS} defaultValue="a" />
        <button>ok</button>
      </form>,
    );
    const u = userEvent.setup();
    const trigger = screen.getByRole("combobox", { name: "Type" });
    expect(trigger).toHaveTextContent("Alpha");
    trigger.focus();
    await u.keyboard("{Enter}");
    const list = await screen.findByRole("listbox");
    await checkPattern(list, "listbox");
    await u.click(screen.getByRole("option", { name: "Beta" }));
    await waitFor(() => expect(trigger).toHaveTextContent("Beta"));
    await u.click(screen.getByRole("button", { name: "ok" }));
    expect(submitted).toEqual(["b"]);
  });
  test("an error describes the trigger", () => {
    render(<SelectField label="Type" options={OPTIONS} error="Choisissez un type." />);
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveAccessibleDescription(/Choisissez/);
  });
});

// like the client page: a button opens it, and focus must come back to that button
function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return <><button onClick={() => setOpen(true)}>Bloquer ce client</button><ConfirmDialog open={open} onOpenChange={setOpen} title="Bloquer ?" description="Irréversible ou presque." onConfirm={onConfirm} confirmProps={{ "data-x": "1" }} /></>;
}

describe("ConfirmDialog", () => {
  test("follows the alertdialog pattern and is named by its title", async () => {
    render(<Harness onConfirm={() => {}} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Bloquer ce client" }));
    const dlg = await screen.findByRole("alertdialog", { name: "Bloquer ?" });
    expect(dlg).toHaveAccessibleDescription(/Irréversible/);
    await checkPattern(dlg, "alertdialog");
  });
  test("Cancel closes without confirming; Confirm runs the action once and is marked for the agent bridge", async () => {
    const onConfirm = vi.fn();
    const u = userEvent.setup();
    const { unmount } = render(<Harness onConfirm={onConfirm} />);
    await u.click(screen.getByRole("button", { name: "Bloquer ce client" }));
    await u.click(await screen.findByRole("button", { name: "Annuler" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    unmount();
    render(<Harness onConfirm={onConfirm} />);
    await u.click(screen.getByRole("button", { name: "Bloquer ce client" }));
    const ok = await screen.findByRole("button", { name: "Confirmer" });
    expect(ok).toHaveAttribute("data-agent-confirm");
    expect(ok).toHaveAttribute("data-x", "1");
    await u.click(ok);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  test("Escape cancels", async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    const u = userEvent.setup();
    const opener = screen.getByRole("button", { name: "Bloquer ce client" });
    await u.click(opener);
    await screen.findByRole("alertdialog");
    await u.keyboard("{Escape}");
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(opener).toHaveFocus();
  });
});

describe("toast", () => {
  test("is announced, offers an action, and the action runs", async () => {
    const undo = vi.fn();
    render(<Toaster />);
    act(() => { toast("Client bloqué", { action: { label: "Annuler", onAction: undo } }); });
    expect(await screen.findByText("Client bloqué")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Annuler" }));
    expect(undo).toHaveBeenCalledTimes(1);
  });
  test("the close button speaks the page language", async () => {
    render(<Toaster lang="en" />);
    act(() => { toast("Saved"); });
    expect(await screen.findByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});

describe("looks", () => {
  test("buttons and fields are 44 px on phone, and a primary link keeps its text colour", async () => {
    const { checkLook, dangerLook, fieldLook, primaryLook, quietLook } = await import("./looks");
    for (const look of [primaryLook, quietLook, dangerLook, fieldLook, checkLook]) expect(look).toMatch(/(^| )min-h-11( |$)/);
    expect(primaryLook).toContain("text-[var(--color-on-accent)]");
    expect(fieldLook).toContain("text-base");
  });
});

describe("SubNav", () => {
  test("renders a named navigation with current tab and optional count", () => {
    render(
      <SubNav
        label="Réglages"
        here="/admin/settings/users"
        items={[
          { href: "/admin/settings", label: "L'atelier" },
          { href: "/admin/settings/users", label: "Équipe", count: 4 },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Réglages" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "L'atelier" })).not.toHaveAttribute("aria-current");
    const active = screen.getByRole("link", { name: /Équipe/ });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(active).toHaveTextContent("4");
  });
});

describe("FormSection and SaveBar", () => {
  test("renders heading, hint, action and polite save bar", () => {
    render(
      <>
        <FormSection title="Contact" hint="Pour les clients." action={<button type="button">Tester</button>}>
          <p>Champ</p>
        </FormSection>
        <SaveBar>
          <button type="submit">Enregistrer</button>
        </SaveBar>
      </>,
    );
    expect(screen.getByRole("heading", { name: "Contact", level: 2 })).toBeInTheDocument();
    expect(screen.getByText("Pour les clients.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tester" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enregistrer" }).closest("[data-savebar]")).toHaveAttribute("aria-live", "polite");
  });
});
