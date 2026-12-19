// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { ARTICLES } from "@/lib/admin/help/articles";
import { FirstRun } from "./FirstRun";

describe("FirstRun (CON-314)", () => {
  test("says what the page is for, offers the first thing to do and the help article", () => {
    render(<FirstRun icon="file-text" help="demande-du-site" title="Pas encore de devis." line="Un devis se fait depuis une demande." action={<Link href="/admin/requests">Ouvrir la boîte</Link>} lang="fr" />);
    expect(screen.getByRole("heading", { level: 2, name: "Pas encore de devis." })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Pas encore de devis." })).toHaveTextContent("Un devis se fait depuis une demande.");
    expect(screen.getByRole("link", { name: "Ouvrir la boîte" })).toHaveAttribute("href", "/admin/requests");
    expect(screen.getByRole("link", { name: "Comment faire" })).toHaveAttribute("href", "/admin/aide/demande-du-site");
  });

  test("a role that cannot do the first thing reads the sentence without a button", () => {
    render(<FirstRun icon="boxes" help="stock" title="Aucun matériau." line="Ajoutez vos matériaux." lang="en" />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "How to do it" })).toHaveAttribute("href", "/admin/aide/stock");
  });

  test("a plain click opens the help panel beside the page instead of leaving it", async () => {
    const asked: (string | null)[] = [];
    const listen = (e: Event) => asked.push((e as CustomEvent<string | null>).detail);
    window.addEventListener("adm:help", listen);
    render(<FirstRun icon="truck" help="livrer" title="Aucune livraison." line="Une commande prête apparaît ici." lang="fr" />);
    await userEvent.setup().click(screen.getByRole("link", { name: "Comment faire" }));
    window.removeEventListener("adm:help", listen);
    expect(asked).toEqual(["livrer"]);
    expect(window.location.pathname).not.toBe("/admin/aide/livrer");
  });
});

/** every page's `help="…"` names an article that exists, so "Comment faire" never opens on nothing */
describe("FirstRun help ids", () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [p] : [];
  });
  const uses = files("app/admin").flatMap((f) => {
    const src = readFileSync(f, "utf8");
    return [...src.matchAll(/<FirstRun\b[^>]*?\bhelp="([^"]+)"/g)].map((m) => ({ f, id: m[1] }));
  });

  test("finds the pages (the scan itself works)", () => {
    expect(uses.length).toBeGreaterThanOrEqual(15);
  });

  test("each id is an article", () => {
    const ids = new Set(ARTICLES.map((a) => a.id));
    expect(uses.filter((u) => !ids.has(u.id)).map((u) => `${u.f} ${u.id}`)).toEqual([]);
  });
});
