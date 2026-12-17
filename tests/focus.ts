import { waitFor } from "@testing-library/react";
import { expect } from "vitest";

/**
 * Waits until focus is inside `el`. A menu moves focus to its first item a frame after it opens,
 * as in a browser, so `checkPattern(menu, "menu")` straight after `findByRole("menu")` sees focus
 * still on the trigger and fails, now and then in the full run and every time alone (CON-282).
 * Call it between opening a menu and checking its pattern.
 */
export const focusInside = (el: Element) => waitFor(() => expect(el.contains(document.activeElement)).toBe(true), { timeout: 2000 });
