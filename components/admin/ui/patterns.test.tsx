// @vitest-environment jsdom
// CON-50: every admin kit control against its WAI-ARIA pattern (UI SDK `checkPattern`).
// checkPattern checks roles, names, one tab stop, arrows, Home/End, Escape, and that focus
// never falls to the body. Fast, no browser: the e2e keeps the real-page checks.
// NumberField, SelectField (listbox) and ConfirmDialog (alertdialog) are covered in kit.test.tsx.
import { checkPattern } from "@ui-sdk/core/testing";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { kitText } from "@/lib/admin/ui/strings";
import { ActionMenu } from "./ActionMenu";
import { Menu, MenuContent, MenuItem, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "./menu";
import { Segmented } from "./segmented";
import { Sheet } from "./Sheet";

// What a browser does and jsdom does not: a modal <dialog> takes focus when it opens and gives
// it back to the opener when it closes.
const focusables = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";
const opener = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  opener.set(this, document.activeElement);
  this.open = true;
  (this.querySelector<HTMLElement>("[autofocus]") ?? this.querySelector<HTMLElement>(focusables))?.focus();
};
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  this.open = false;
  (opener.get(this) as HTMLElement | null)?.focus?.();
  this.dispatchEvent(new Event("close"));
};

// Astryx menus are native popovers: the browser fires "toggle" and closes the top
// popover="auto" on Escape. Only the Astryx test installs this; UI SDK's menus run on the
// shared no-op stubs from tests/dom-setup.ts, as UI SDK's testing guide asks.
function nativePopovers() {
  const saved = { show: HTMLElement.prototype.showPopover, hide: HTMLElement.prototype.hidePopover, toggle: HTMLElement.prototype.togglePopover };
  const shown: HTMLElement[] = [];
  const set = (el: HTMLElement, open: boolean) => {
    const i = shown.indexOf(el);
    if (open === (i >= 0)) return;
    if (open) shown.push(el); else shown.splice(i, 1);
    el.toggleAttribute("data-test-popover-open", open);
    el.dispatchEvent(Object.assign(new Event("toggle"), { oldState: open ? "closed" : "open", newState: open ? "open" : "closed" }));
  };
  HTMLElement.prototype.showPopover = function (this: HTMLElement) { set(this, true); };
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) { set(this, false); };
  HTMLElement.prototype.togglePopover = function (this: HTMLElement, force?: boolean | { force?: boolean }) {
    const want = typeof force === "boolean" ? force : force?.force ?? !shown.includes(this);
    set(this, want);
    return want;
  };
  const esc = (e: KeyboardEvent) => {
    const top = [...shown].reverse().find((el) => el.getAttribute("popover") === "auto");
    if (e.key === "Escape" && top) set(top, false);
  };
  document.addEventListener("keydown", esc);
  // dom-setup.ts shows every popover; here a closed one is hidden, as in a browser
  const css = document.head.appendChild(Object.assign(document.createElement("style"), { textContent: "[popover]:not([data-test-popover-open]) { display: none !important }" }));
  return () => {
    css.remove();
    Object.assign(HTMLElement.prototype, { showPopover: saved.show, hidePopover: saved.hide, togglePopover: saved.toggle });
    document.removeEventListener("keydown", esc);
  };
}

/** a menu moves focus to its first item a frame after it opens, as in a browser */
const focusInside = (el: Element) => waitFor(() => expect(el.contains(document.activeElement)).toBe(true), { timeout: 2000 });

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

function View({ label = "Affichage" }: { label?: string }) {
  const [v, setV] = useState<"list" | "board" | "cal">("list");
  return (
    <Segmented label={label} value={v} onValueChange={setV}
      options={[{ value: "list", label: "Liste" }, { value: "board", label: "Tableau" }, { value: "cal", label: "Agenda" }]} />
  );
}

describe("Segmented", () => {
  test("follows the radio-group pattern", async () => {
    render(<View />);
    await checkPattern(screen.getByRole("radiogroup", { name: "Affichage" }), "radio-group");
  });
  test("arrows move the choice", async () => {
    render(<View />);
    await userEvent.click(screen.getByRole("radio", { name: "Liste" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Tableau" })).toBeChecked();
  });
  test("an icon-only choice is still named", async () => {
    function Size() {
      const [v, setV] = useState<"s" | "l">("s");
      return <Segmented label="Taille" value={v} onValueChange={setV} options={[{ value: "s", label: "Petit", icon: <svg />, hideLabel: true }, { value: "l", label: "Grand", icon: <svg />, hideLabel: true }]} />;
    }
    render(<Size />);
    await checkPattern(screen.getByRole("radiogroup", { name: "Taille" }), "radio-group");
    expect(screen.getByRole("radio", { name: "Grand" })).toBeInTheDocument();
  });
  test("a group without a name fails the check (the test is not toothless)", async () => {
    render(<View label="" />);
    await expect(checkPattern(screen.getByRole("radiogroup"), "radio-group")).rejects.toThrow();
  });
});

describe("Menu", () => {
  test("an open menu follows the menu pattern and runs the chosen item", async () => {
    const onRename = vi.fn();
    render(
      <Menu>
        <MenuTrigger>Actions</MenuTrigger>
        <MenuContent>
          <MenuItem value="rename" label="Renommer" onSelect={onRename} />
          <MenuItem value="copy" label="Dupliquer" />
          <MenuItem value="delete" label="Supprimer" destructive />
        </MenuContent>
      </Menu>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Actions" }));
    const menu = await screen.findByRole("menu");
    await focusInside(menu);
    await checkPattern(menu, "menu");
    // checkPattern pressed Enter on an item: the first one, so its action ran
    expect(onRename).toHaveBeenCalled();
  });
  test("a radio group inside the menu follows the pattern too", async () => {
    function Theme() {
      const [t, setT] = useState("light");
      return (
        <Menu>
          <MenuTrigger>Thème</MenuTrigger>
          <MenuContent>
            <MenuRadioGroup value={t} onValueChange={(v) => setT(String(v))}>
              <MenuRadioItem value="light">Clair</MenuRadioItem>
              <MenuRadioItem value="dark">Sombre</MenuRadioItem>
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      );
    }
    render(<Theme />);
    await userEvent.click(screen.getByRole("button", { name: "Thème" }));
    const menu = await screen.findByRole("menu");
    await focusInside(menu);
    await checkPattern(menu, "menu");
  });
});

describe("ActionMenu", () => {
  let restore = () => {};
  beforeEach(() => { restore = nativePopovers(); });
  afterEach(() => restore());
  test("the … button is named and its open menu follows the menu pattern", async () => {
    const onArchive = vi.fn();
    render(<ActionMenu items={[{ label: "Archiver", onClick: onArchive }, { label: "Supprimer", variant: "destructive", onClick: () => {} }]} />);
    const trigger = screen.getByRole("button", { name: kitText("fr").more });
    await userEvent.click(trigger);
    const menu = await screen.findByRole("menu");
    await focusInside(menu);
    await checkPattern(menu, "menu");
  });
});

describe("Sheet", () => {
  test("an open sheet follows the dialog pattern and Escape closes it", async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return <><button type="button" onClick={() => setOpen(true)}>Payer</button><Sheet open={open} onOpenChange={setOpen} title="Enregistrer un paiement" purpose="info"><button type="button">Valider</button></Sheet></>;
    }
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Payer" }));
    const dlg = await screen.findByRole("dialog", { name: "Enregistrer un paiement" });
    await checkPattern(dlg, "dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Payer" })).toHaveFocus();
  });
});
