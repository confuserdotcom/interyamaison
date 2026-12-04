import { describe, expect, it } from "vitest";
import { TOKEN_RE, designPath, shareText, whatsappShare } from "./share";

const token = "a".repeat(64);

describe("saved design links", () => {
  it("is /<lang>/design/<token>", () => {
    expect(designPath("fr", token)).toBe(`/fr/design/${token}`);
    expect(designPath("en", token)).toBe(`/en/design/${token}`);
  });
  it("accepts only a 64-hex token", () => {
    expect(TOKEN_RE.test(token)).toBe(true);
    expect(TOKEN_RE.test("A".repeat(64))).toBe(false);
    expect(TOKEN_RE.test("a".repeat(63))).toBe(false);
    expect(TOKEN_RE.test(`${"a".repeat(64)}/x`)).toBe(false);
  });
  it("puts the link on its own line in both languages", () => {
    expect(shareText("fr", "Miroir arche", "https://x/fr/design/1")).toBe("Voici ma composition Interya : Miroir arche\nhttps://x/fr/design/1");
    expect(shareText("en", "Arch mirror", "https://x/en/design/1").split("\n")[1]).toBe("https://x/en/design/1");
  });
  it("encodes the whole message for WhatsApp, with no number", () => {
    expect(whatsappShare("a b\nc&d")).toBe("https://wa.me/?text=a%20b%0Ac%26d");
  });
});
