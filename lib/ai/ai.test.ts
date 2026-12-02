import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ownPhoto } from "./jobs";
import { misnamed, pickImage, pickText } from "./pick";
import { DEFAULT_PROMPTS, effective } from "./prompts";
import { type ReplyContext, replyAsk, replyFacts, tidyDraft } from "./reply";

describe("pick: provider from the environment only", () => {
  it("none without keys", () => {
    expect(pickText({})).toBeNull();
    expect(pickImage({})).toBeNull();
  });
  it("first key in the order wins", () => {
    expect(pickText({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe("openai");
    expect(pickText({ ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o" })).toBe("anthropic");
    expect(pickImage({ OPENAI_API_KEY: "o", GEMINI_API_KEY: "g" })).toBe("gemini");
  });
  it("a named provider with its key wins, case and spaces ignored", () => {
    expect(pickImage({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o", AI_IMAGE_PROVIDER: " OpenAI " })).toBe("openai");
  });
  it("a named provider without its key falls back and is reported", () => {
    const env = { GEMINI_API_KEY: "g", AI_IMAGE_PROVIDER: "higgsfield", AI_TEXT_PROVIDER: "nope" };
    expect(pickImage(env)).toBe("gemini");
    expect(misnamed(env)).toEqual(["AI_TEXT_PROVIDER=nope", "AI_IMAGE_PROVIDER=higgsfield"]);
  });
  it("Higgsfield needs both halves of its key; blank values do not count", () => {
    expect(pickImage({ HIGGSFIELD_API_KEY_ID: "id" })).toBeNull();
    expect(pickImage({ HIGGSFIELD_API_KEY_ID: "id", HIGGSFIELD_API_KEY_SECRET: "  " })).toBeNull();
    expect(pickImage({ HIGGSFIELD_API_KEY_ID: "id", HIGGSFIELD_API_KEY_SECRET: "s" })).toBe("higgsfield");
  });
  it("prototype names are not providers", () => {
    expect(pickText({ AI_TEXT_PROVIDER: "constructor", GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(misnamed({ AI_IMAGE_PROVIDER: "toString" })).toEqual(["AI_IMAGE_PROVIDER=tostring"]);
  });
  it("Higgsfield never answers text", () => {
    expect(pickText({ HIGGSFIELD_API_KEY_ID: "id", HIGGSFIELD_API_KEY_SECRET: "s", AI_TEXT_PROVIDER: "higgsfield" })).toBeNull();
  });
});

describe("ownPhoto: jobs only fetch our own studio folder", () => {
  const base = "https://abc.supabase.co";
  const good = `${base}/storage/v1/object/public/products/studio/2026/x.jpg`;
  it("accepts the studio folder", () => expect(ownPhoto(good, base)).toBe(true));
  it("refuses other hosts, folders, traversal and junk", () => {
    expect(ownPhoto(good.replace("abc", "evil"), base)).toBe(false);
    expect(ownPhoto(`${base}/storage/v1/object/public/products/other/x.jpg`, base)).toBe(false);
    expect(ownPhoto(`${base}/storage/v1/object/public/products/studio/%2E%2E/secret`, base)).toBe(false);
    expect(ownPhoto("http://169.254.169.254/latest", base)).toBe(false);
    expect(ownPhoto("not a url", base)).toBe(false);
    expect(ownPhoto(good, "")).toBe(false);
  });
});

describe("prompts", () => {
  it("an empty row means the built-in text", () => {
    expect(effective("reply", "")).toBe(DEFAULT_PROMPTS.reply);
    expect(effective("studio", "   ")).toBe(DEFAULT_PROMPTS.studio);
    expect(effective("reply", null)).toBe(DEFAULT_PROMPTS.reply);
  });
  it("the manager's text wins, trimmed", () => expect(effective("reply", "  Sois bref.\n")).toBe("Sois bref."));
});

describe("reply context", () => {
  const ctx: ReplyContext = {
    atelier: "Atelier", city: "Oujda", hours: "lun-sam 9h-19h", phone: null, lang: "en",
    client: { name: "Sara", city: "Fès" }, source: "WhatsApp", topic: null, message: "x".repeat(3000),
    details: [["Largeur", "80 cm"]],
    history: Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? "atelier" as const : "client" as const, text: `m${i}` })),
  };
  it("facts carry only what the atelier published", () => {
    expect(replyFacts(ctx)).toBe("Atelier : Atelier, Oujda.\nHoraires : lun-sam 9h-19h.");
    expect(replyFacts({ ...ctx, phone: "+212600000000" })).toContain("+212600000000");
  });
  it("the ask names the language, clips the message and keeps the last 8 exchanges", () => {
    const a = replyAsk(ctx);
    expect(a).toContain("anglais");
    expect(a).toContain("Sara, Fès");
    expect(a).toContain("- Largeur : 80 cm");
    expect(a).toContain(`${"x".repeat(2000)}…`);
    expect(a).not.toContain("m3\n");
    expect(a).toContain("- Client : m4");
    expect(a).toContain("- Atelier : m11");
  });
  it("tidyDraft strips quotes and bold and caps length", () => {
    expect(tidyDraft('  « Bonjour **Sara**, merci. »  ')).toBe("Bonjour Sara, merci.");
    expect(tidyDraft("a".repeat(2000))).toHaveLength(1500);
  });
});
