// @vitest-environment jsdom
import { checkPattern } from "@ui-sdk/core/testing";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { defineView, parseView } from "@/lib/admin/views/query";
import type { ViewField } from "./types";
import { ViewBar } from "./ViewBar";
import { ViewBoard } from "./ViewBoard";
import { ViewEmpty } from "./ViewEmpty";
import { ViewTable } from "./ViewTable";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }) }));

const spec = defineView({
  layouts: ["list", "board", "cards"],
  filters: { stage: z.enum(["new", "quoted", "ordered"]) },
  sorts: ["last", "name"],
  groups: ["stage"],
  defaults: { view: "list", sort: "-last", group: "stage" },
});
const STAGE: ViewField = {
  key: "stage",
  label: "Étape",
  options: [
    { value: "new", label: "Nouveau" },
    { value: "quoted", label: "Devis envoyé" },
    { value: "ordered", label: "Commandé" },
  ],
};
const nav = (qs = "") => ({ spec, query: parseView(spec, new URLSearchParams(qs)), path: "/admin/clients", page: "clients" });
const SORTS = [{ key: "last", label: "Dernière activité" }, { key: "name", label: "Nom" }];

beforeEach(() => {
  replace.mockClear();
  // the cookie lives under /admin, like the real pages
  window.history.replaceState(null, "", "/admin/clients");
  document.cookie = "adm-ui=; Max-Age=0; Path=/admin";
});

describe("ViewBar", () => {
  test("the layout switch follows the radio group pattern, writes the address and remembers the layout", async () => {
    render(<ViewBar nav={nav()} fields={[STAGE]} sorts={SORTS} searchLabel="Nom ou téléphone" />);
    const sw = screen.getByRole("radiogroup", { name: "Affichage" });
    await checkPattern(sw, "radio-group");
    await userEvent.setup().click(within(sw).getByRole("radio", { name: /Tableau/ }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients?view=board", { scroll: false }));
    expect(decodeURIComponent(document.cookie)).toContain('"clients":"board"');
  });

  test("the filter menu follows the menu pattern; a checked value becomes a chip that removes it", async () => {
    const u = userEvent.setup();
    const { rerender } = render(<ViewBar nav={nav()} fields={[STAGE]} sorts={SORTS} searchLabel="Nom" />);
    screen.getByRole("button", { name: /Filtrer/ }).focus();
    await u.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    await checkPattern(menu, "menu");
    await u.click(screen.getByRole("menuitemcheckbox", { name: "Devis envoyé" }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients?f=stage%3Aquoted", { scroll: false }));

    rerender(<ViewBar nav={nav("f=stage:quoted")} fields={[STAGE]} sorts={SORTS} searchLabel="Nom" />);
    await u.keyboard("{Escape}");
    await u.click(screen.getByRole("button", { name: "Retirer le filtre Étape : Devis envoyé" }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients", { scroll: false }));
  });

  test("the sort menu changes the key and the order apart: one never moves the other", async () => {
    const u = userEvent.setup();
    render(<ViewBar nav={nav()} fields={[]} sorts={SORTS} searchLabel="Nom" />);
    await u.click(screen.getByRole("button", { name: /Tri/ }));
    await u.click(await screen.findByRole("menuitemradio", { name: SORTS[1].label }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients?sort=-name", { scroll: false }));
    await u.click(screen.getByRole("menuitemradio", { name: "Croissant" }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients?sort=last", { scroll: false }));
  });

  test("search waits for a pause, then writes q once", async () => {
    const u = userEvent.setup();
    render(<ViewBar nav={nav()} fields={[]} sorts={SORTS} searchLabel="Nom" lang="en" />);
    await u.type(screen.getByRole("searchbox", { name: "Search" }), "Fatima");
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/clients?q=Fatima", { scroll: false }));
    expect(replace).toHaveBeenCalledTimes(1);
  });
});

describe("ViewEmpty", () => {
  test("offers to clear filters and search in one press", async () => {
    render(<ViewEmpty nav={nav("q=zz&f=stage:new")} title="Aucun client ne correspond." />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Effacer les filtres" }));
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith("/admin/clients", { scroll: false }));
  });
});

const ITEMS = [
  { id: "c1", title: "Fatima Benali", href: "/admin/clients/c1", column: "new" },
  { id: "c2", title: "Youssef Amrani", href: "/admin/clients/c2", column: "quoted" },
];

describe("ViewTable", () => {
  test("a row with a page is one link; a row without one is plain, its button still works", async () => {
    const press = vi.fn();
    render(
      <ViewTable
        nav={nav()}
        caption="Boîte"
        rows={ITEMS}
        rowKey={(i) => i.id}
        href={(i) => (i.id === "c2" ? null : i.href)}
        columns={[
          { key: "name", label: "Nom", cell: (i) => i.title },
          { key: "act", label: "Actions", cell: (i) => <button onClick={() => press(i.id)}>Traiter {i.title}</button> },
        ]}
      />,
    );
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/admin/clients/c1"]);
    expect(screen.getByRole("cell", { name: "Youssef Amrani" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Traiter Youssef Amrani" }));
    expect(press).toHaveBeenCalledWith("c2");
  });
});

describe("ViewBoard", () => {
  test("one column per value with its count; the phone column switch is a radio group", async () => {
    render(<ViewBoard field={STAGE} items={ITEMS} />);
    expect(screen.getByRole("region", { name: "Nouveau, 1 élément" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Commandé, 0 élément" })).toBeInTheDocument();
    await checkPattern(screen.getByRole("radiogroup", { name: "Colonne" }), "radio-group");
    // read-only board: nothing to grab
    expect(screen.queryByRole("button", { name: /Déplacer/ })).toBeNull();
  });

  test("keyboard: Space picks up, arrows move, Space drops; each step is read out", async () => {
    const onMove = vi.fn();
    const u = userEvent.setup();
    render(<ViewBoard field={STAGE} items={ITEMS} onMove={onMove} />);
    screen.getByRole("button", { name: "Déplacer : Fatima Benali" }).focus();
    await u.keyboard(" ");
    expect(screen.getByText("Fatima Benali prise, dans Nouveau.")).toBeInTheDocument();
    await u.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByText("Au-dessus de Commandé.")).toBeInTheDocument();
    // focus stays on the grip although the card changed column
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Déplacer : Fatima Benali" }));
    await u.keyboard(" ");
    expect(onMove).toHaveBeenCalledWith(ITEMS[0], "ordered");
    expect(within(screen.getByRole("region", { name: /^Commandé/ })).getByText("Fatima Benali")).toBeInTheDocument();
  });

  test("Escape puts the card back; a failed save puts it back too", async () => {
    const onMove = vi.fn().mockRejectedValue(new Error("no"));
    const u = userEvent.setup();
    render(<ViewBoard field={STAGE} items={ITEMS} onMove={onMove} />);
    screen.getByRole("button", { name: "Déplacer : Youssef Amrani" }).focus();
    await u.keyboard(" {ArrowLeft}{Escape}");
    expect(onMove).not.toHaveBeenCalled();
    expect(within(screen.getByRole("region", { name: /^Devis envoyé/ })).getByText("Youssef Amrani")).toBeInTheDocument();

    await u.keyboard(" {ArrowRight} ");
    await waitFor(() => expect(screen.getByText("Youssef Amrani remise à sa place.")).toBeInTheDocument());
    expect(within(screen.getByRole("region", { name: /^Devis envoyé/ })).getByText("Youssef Amrani")).toBeInTheDocument();
  });
});
