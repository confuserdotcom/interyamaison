import { describe, expect, test } from "vitest";
import { planSend } from "./policy";

const now = new Date("2026-12-01T10:00:00Z");
const tpl = { name: "order_update", params: ["Sara", "C-2026-0001"] };

describe("planSend", () => {
  test("inside the window: free text", () => {
    expect(planSend({ windowUntil: "2026-12-01T20:00:00Z", now, templatesOn: false, template: tpl })).toEqual({ mode: "text" });
  });
  test("outside the window, templates off (the default): nothing, so nothing is paid", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: false, template: tpl })).toEqual({ mode: "none", reason: "closed" });
    expect(planSend({ windowUntil: "2026-12-01T09:59:59Z", now, templatesOn: false, template: tpl })).toEqual({ mode: "none", reason: "closed" });
  });
  test("outside the window, templates on: the approved template", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: true, template: tpl })).toEqual({ mode: "template", ...tpl });
  });
  test("templates on but no template for this message: nothing", () => {
    expect(planSend({ windowUntil: null, now, templatesOn: true, template: null })).toEqual({ mode: "none", reason: "closed" });
  });
});
