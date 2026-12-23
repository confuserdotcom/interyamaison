import { describe, expect, it } from "vitest";
import { assistantOpen } from "./access";

describe("who has the assistant (CON-335)", () => {
  const key = { ANTHROPIC_API_KEY: "k" };
  it("nobody by default, even with a key: the site's advisor uses the same one", () => {
    expect(assistantOpen("owner", key)).toBe(false);
    expect(assistantOpen("owner", { ...key, ASSISTANT_OPEN_TO: "yes" })).toBe(false);
  });
  it("the owner first, then the team", () => {
    expect(assistantOpen("owner", { ...key, ASSISTANT_OPEN_TO: "owner" })).toBe(true);
    expect(assistantOpen("manager", { ...key, ASSISTANT_OPEN_TO: "owner" })).toBe(false);
    expect(assistantOpen("artisan", { ...key, ASSISTANT_OPEN_TO: " team " })).toBe(true);
  });
  it("nobody without a key", () => {
    expect(assistantOpen("owner", { ASSISTANT_OPEN_TO: "team" })).toBe(false);
  });
});
