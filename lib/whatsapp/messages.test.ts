import { describe, expect, test } from "vitest";
import { confirmText, genericReply, siteMessage } from "./messages";

describe("whatsapp texts", () => {
  test("the site's ready message names the request", () => {
    expect(siteMessage({ lang: "fr", number: "D-2026-0012" })).toBe("Bonjour ! Ma demande D-2026-0012");
    expect(siteMessage({ lang: "en", number: "D-2026-0012" })).toBe("Hello! My request D-2026-0012");
  });
  test("the confirmation has the link when there is one, in the client's language", () => {
    const fr = confirmText({ lang: "fr", client: "Sara Lamrani", atelier: "Interya", number: "D-2026-0012", url: "https://interya.ma/suivi/abc" });
    expect(fr).toContain("Bonjour Sara");
    expect(fr).toContain("https://interya.ma/suivi/abc");
    const en = confirmText({ lang: "en", client: "Sara", atelier: "Interya", number: "D-2026-0012", url: null });
    expect(en).toContain("Hello Sara");
    expect(en).not.toContain("http");
  });
  test("the generic reply never carries a link", () => {
    expect(genericReply({ lang: "fr", atelier: "Interya" })).not.toContain("http");
  });
});
