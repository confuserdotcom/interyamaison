import { describe, expect, test } from "vitest";
import { advisorOffFor } from "./offline";

describe("advisorOffFor (CON-385)", () => {
  test("a wrong key or an empty account turns the advisor off", () => {
    expect(advisorOffFor(401, "invalid x-api-key")).toBe(true);
    expect(advisorOffFor(403, "permission_error")).toBe(true);
    expect(advisorOffFor(400, "Your credit balance is too low to access the Anthropic API.")).toBe(true);
  });

  test("a busy or failing provider, or a bad request, is a passing failure", () => {
    expect(advisorOffFor(429, "rate_limit_error")).toBe(false);
    expect(advisorOffFor(529, "overloaded_error")).toBe(false);
    expect(advisorOffFor(500)).toBe(false);
    expect(advisorOffFor(400, "messages: text content blocks must be non-empty")).toBe(false);
    expect(advisorOffFor(undefined)).toBe(false);
  });
});
