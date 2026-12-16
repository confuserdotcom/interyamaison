// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { RecordFact, RecordLayout, WhatsAppIcon } from "./RecordLayout";

const back = { label: "Commandes", href: "/admin/orders" };
const facts = <RecordFact label="Client"><a href="#client">Salma B.</a></RecordFact>;
afterEach(() => void vi.restoreAllMocks());

describe("RecordLayout", () => {
  test("back, title, primary, secondary, menu, facts, main: that is the Tab order too", () => {
    const { container } = render(
      <RecordLayout back={back} title="C-2026-0004" primary={{ label: "Lancer la fabrication", onSelect: () => {} }}
        secondary={{ label: "Écrire", href: "/x", icon: <WhatsAppIcon /> }} menu={[{ label: "Imprimer", onClick: () => {} }]} facts={facts}>
        <button>Ajouter une note</button>
      </RecordLayout>,
    );
    const order = [...container.querySelectorAll("a, button")].map((e) => e.getAttribute("aria-label") ?? e.textContent);
    expect(order).toEqual(["Commandes", "Lancer la fabrication", "Écrire", "Plus d'actions", "Salma B.", "Ajouter une note"]);
    expect(container.querySelectorAll("[tabindex]:not([tabindex='0']):not([tabindex='-1'])")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("C-2026-0004");
    expect(within(screen.getByRole("complementary", { name: "En bref" })).getByText("Client")).toBeInTheDocument();
    // the page already has its <main>: the layout must not add a second one (CON-115)
    expect(container.querySelector("main")).toBeNull();
  });

  test("one solid button; WhatsApp's green is on its icon only", () => {
    const { container } = render(
      <RecordLayout back={back} title="x" primary={{ label: "Go", onSelect: () => {} }} secondary={{ label: "Écrire", href: "/x", icon: <WhatsAppIcon /> }} facts={facts}>y</RecordLayout>,
    );
    expect(container.querySelectorAll('[class*="bg-[var(--color-accent)]"]')).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Écrire" }).className).not.toMatch(/success|bg-\[var\(--color-accent/);
    expect(container.querySelector("[data-whatsapp-icon]")!.getAttribute("class")).toContain("--color-icon-success");
  });

  test("an outside link (WhatsApp) opens in a new tab and still runs its action, to log the reply", () => {
    const log = vi.fn();
    render(
      <RecordLayout back={back} title="x" primary={{ label: "Répondre sur WhatsApp", href: "https://wa.me/212600000000", external: true, onSelect: log, data: { reply: "whatsapp" } }} facts={facts}>y</RecordLayout>,
    );
    const link = screen.getByRole("link", { name: "Répondre sur WhatsApp" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener");
    expect(link).toHaveAttribute("data-reply", "whatsapp");
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(log).toHaveBeenCalledTimes(1);
  });

  test("\"Envoyer ▾\" sits between the primary and \"…\", outlined, in fr and en", () => {
    const { container, rerender } = render(
      <RecordLayout back={back} title="x" primary={{ label: "Go", onSelect: () => {} }} send={[{ label: "WhatsApp", onClick: () => {} }]} menu={[{ label: "Imprimer", onClick: () => {} }]} facts={facts}>y</RecordLayout>,
    );
    const actions = [...container.querySelectorAll("[data-record-actions] button, [data-record-actions] a")].map((e) => e.getAttribute("aria-label") ?? e.textContent?.trim());
    expect(actions).toEqual(["Go", "Envoyer", "Plus d'actions"]);
    expect(screen.getByRole("button", { name: "Envoyer" }).className).not.toMatch(/bg-\[var\(--color-accent/);
    rerender(<RecordLayout back={back} title="x" send={[{ label: "WhatsApp", onClick: () => {} }]} facts={facts} lang="en">y</RecordLayout>);
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  test("a running primary takes no second press and keeps the focus", () => {
    const go = vi.fn();
    const page = (busy: boolean) => <RecordLayout back={back} title="x" primary={{ label: "Go", busy, onSelect: go }} facts={facts}>y</RecordLayout>;
    const { rerender } = render(page(false));
    const button = screen.getByRole("button", { name: "Go" });
    button.focus();
    fireEvent.click(button);
    rerender(page(true));
    fireEvent.click(button);
    expect(go).toHaveBeenCalledTimes(1);
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  test("says when the connection is gone, and when it is back says nothing; English too", () => {
    let on = true;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => on);
    render(<RecordLayout back={back} title="x" facts={facts} lang="en">y</RecordLayout>);
    const line = screen.getByRole("status");
    expect(line).toBeEmptyDOMElement();
    act(() => { on = false; window.dispatchEvent(new Event("offline")); });
    expect(line).toHaveTextContent("Offline · changes will resume when you reconnect");
    act(() => { on = true; window.dispatchEvent(new Event("online")); });
    expect(line).toBeEmptyDOMElement();
    expect(screen.getByRole("complementary", { name: "At a glance" })).toBeInTheDocument();
  });
});
