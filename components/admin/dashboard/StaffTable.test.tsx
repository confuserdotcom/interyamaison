// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { translator } from "@/lib/admin/i18n";
import { StaffTable } from "./StaffTable";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Personne ${i}`, role: "staff", replies: n - i, requests: 1, first: 1, reply_h: 2 }));
const show = (n: number, lang: "fr" | "en" = "fr") => render(<StaffTable staff={people(n)} shown={6} t={translator(lang)} />).container;
const inView = (c: HTMLElement) => [...c.querySelectorAll("[data-staff-row]")].filter((r) => !r.closest("details")).length;

afterEach(cleanup);

describe("StaffTable (CON-436)", () => {
  test("a small team is all in view, with nothing to open", () => {
    const c = show(6);
    expect(inView(c)).toBe(6);
    expect(c.querySelector("details")).toBeNull();
  });

  test("a big team stops at six, and the others open below", () => {
    const c = show(14);
    expect(inView(c)).toBe(6);
    expect(c.querySelector("summary")?.textContent).toBe("Voir 8 autres personnes");
    expect(c.querySelectorAll("[data-staff-row]").length).toBe(14);
    expect(c.querySelector("details")?.open).toBe(false);
  });

  test("one more person is said in the singular, in both languages", () => {
    expect(show(7).querySelector("summary")?.textContent).toBe("Voir 1 autre personne");
    cleanup();
    expect(show(7, "en").querySelector("summary")?.textContent).toBe("See 1 more person");
  });
});
