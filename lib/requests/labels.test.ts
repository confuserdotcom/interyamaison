import { describe, expect, test } from "vitest";
import { isLate, isTab, searchFilter, waited, waitedFor } from "./labels";
import { escapeHtml, fill, firstName, textToHtml } from "./templates";

describe("waited", () => {
  const now = new Date("2026-11-18T12:00:00Z");
  test.each([
    ["2026-11-18T11:59:40Z", "à l'instant"],
    ["2026-11-18T11:45:00Z", "15 min"],
    ["2026-11-18T07:00:00Z", "5 h"],
    ["2026-11-16T11:00:00Z", "2 j"],
    ["2026-11-18T12:05:00Z", "à l'instant"],
  ])("%s → %s", (from, out) => expect(waited(from, now)).toBe(out));

  test("inside a sentence, never \"depuis à l'instant\"", () => {
    expect(waitedFor("2026-11-18T11:59:40Z", now)).toBe("moins d'une minute");
    expect(waitedFor("2026-11-18T07:00:00Z", now)).toBe("5 h");
  });

  test("a day without reply is late", () => {
    expect(isLate("2026-11-17T12:00:00Z", now)).toBe(true);
    expect(isLate("2026-11-17T12:01:00Z", now)).toBe(false);
  });
});

describe("searchFilter", () => {
  test("searches number, name and e-mail", () => {
    expect(searchFilter(" Salma ")).toBe("number.ilike.*Salma*,client_name.ilike.*Salma*,client_email.ilike.*Salma*");
  });
  test("a phone typed with 0 or spaces finds the stored +212 number", () => {
    expect(searchFilter("06 12 34")).toContain("client_phone.ilike.*61234*");
  });
  test("characters that would break the filter are dropped", () => {
    expect(searchFilter("a,b)(c*")).toBe("number.ilike.*a b c*,client_name.ilike.*a b c*,client_email.ilike.*a b c*");
    expect(searchFilter("  ,() ")).toBeNull();
  });
  test("tabs are checked", () => {
    expect(isTab("todo")).toBe(true);
    expect(isTab("constructor")).toBe(false);
  });
});

describe("templates", () => {
  const v = { name: "Salma Benali", number: "D-2026-0007", atelier: "Interya" };
  test("fills the first name and the number", () => {
    expect(fill("whatsapp", "fr", v)).toBe("Bonjour Salma, ici l'atelier Interya. Merci pour votre demande D-2026-0007. ");
    expect(fill("autoSubject", "en", v)).toBe("We have received your request D-2026-0007");
  });
  test("an unknown language falls back to French", () => {
    expect(fill("emailSubject", "ar", v)).toBe("Votre demande D-2026-0007");
  });
  test("names and text are escaped in HTML e-mails", () => {
    expect(escapeHtml(`<b>"x"&'y'</b>`)).toBe("&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;");
    expect(textToHtml("Bonjour <Salma>,\n\nLigne 1\nLigne 2")).toBe("<p>Bonjour &lt;Salma&gt;,</p>\n<p>Ligne 1<br>Ligne 2</p>");
  });
  test("first name", () => expect(firstName("  Salma  Benali ")).toBe("Salma"));
});
