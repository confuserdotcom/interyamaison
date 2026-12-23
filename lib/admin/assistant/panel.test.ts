import { describe, expect, it } from "vitest";
import { type StreamEvent, type Turn, applyEvent, bits, nextStep, replay, takeEvents } from "./panel";

const turn = (): Turn => ({ key: "a", text: "combien ?", photos: [], parts: [], state: "waiting" });
const play = (...events: StreamEvent[]) => events.reduce(applyEvent, turn());
const sse = (...events: unknown[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");

describe("reading the stream (CON-335)", () => {
  it("gives the same events however the bytes are cut", () => {
    const all = sse({ type: "conversation", id: "c" }, { type: "text", text: "Déjà\n\nvu" }, { type: "done", last: 3 });
    for (let size = 1; size < all.length; size += 7) {
      let rest = "";
      const got: StreamEvent[] = [];
      for (let i = 0; i < all.length; i += size) {
        const r = takeEvents(rest + all.slice(i, i + size));
        rest = r.rest;
        got.push(...r.events);
      }
      expect(got.map((e) => e.type)).toEqual(["conversation", "text", "done"]);
      expect(rest).toBe("");
    }
  });

  it("skips a line that is not an event", () => {
    expect(takeEvents(": ping\n\ndata: {oops\n\n").events).toEqual([]);
  });
});

describe("a turn on screen", () => {
  const tool: StreamEvent = { type: "tool", id: "t", name: "list", input: { kind: "order" } };

  it("joins words, then a reading with its rows, then more words", () => {
    const card = { type: "list" as const, kind: "order", title: "Commandes", heads: [], rows: [], total: 0, next: null };
    const t = play({ type: "text", text: "Je " }, { type: "text", text: "regarde." }, tool, { type: "result", id: "t", name: "list", error: false, card }, { type: "text", text: "Aucune." }, { type: "done", last: 5 });
    expect(t.parts).toMatchObject([{ type: "text", text: "Je regarde." }, { type: "tool", state: "done", card, input: { kind: "order" } }, { type: "text", text: "Aucune." }]);
    expect(t.state).toBe("done");
  });

  it("takes back only the words of a dropped answer, and says why it stopped", () => {
    const t = play({ type: "text", text: "Bien." }, tool, { type: "result", id: "t", name: "list", error: false }, { type: "text", text: "Je ne" }, { type: "drop" }, { type: "stop", reason: "refused", message: "non" });
    expect(t.parts.map((p) => p.type)).toEqual(["text", "tool"]);
    expect(t).toMatchObject({ state: "failed", stop: { reason: "refused", message: "non" } });
  });

  it("leaves no reading turning when the answer stops", () => {
    expect(play(tool, { type: "stop", reason: "failed", message: "x" }).parts).toMatchObject([{ state: "failed" }]);
  });

  it("offers to try again only where that can help", () => {
    for (const r of ["busy", "network", "photo", "unavailable"] as const) expect(nextStep(r), r).toBe("retry");
    for (const r of ["cap_person", "cap_company", "off", "refused", "too_long", "denied"] as const) expect(nextStep(r), r).toBeNull();
    expect([nextStep("conversation_full"), nextStep("changed"), nextStep("login"), nextStep("mfa"), nextStep("mfa-setup")]).toEqual(["new", "reload", "login", "code", "setup"]);
  });
});

describe("a past conversation", () => {
  const at = (n: number) => `2026-12-23T10:0${n}:00Z`;

  it("comes back as it was said, photos with their message, no word of the server's own", () => {
    const turns = replay([
      { role: "user", content: [{ type: "text", text: "combien ?" }], created_at: at(1) },
      { role: "system", content: [{ type: "text", text: "It is Tuesday" }], created_at: at(1) },
      { role: "assistant", content: [{ type: "thinking", thinking: "" }, { type: "tool_use", id: "t", name: "list", input: { kind: "order" } }, { type: "tool_use", id: "u", name: "get", input: {} }], created_at: at(1) },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "3 in all" }, { type: "tool_result", tool_use_id: "u", content: "no", is_error: true }], created_at: at(1) },
      { role: "assistant", content: [{ type: "text", text: "Trois." }], created_at: at(1) },
      { role: "user", content: [{ type: "text", text: "et ça ?" }], created_at: at(4) },
    ], [{ id: "p", url: "u", created_at: at(3) }]);
    expect(turns.map((t) => [t.text, t.photos.length])).toEqual([["combien ?", 0], ["et ça ?", 1]]);
    expect(turns[0].parts).toMatchObject([{ id: "t", state: "done", input: { kind: "order" } }, { id: "u", state: "failed" }, { type: "text", text: "Trois." }]);
    expect(JSON.stringify(turns)).not.toContain("Tuesday");
  });
});

describe("the assistant's words", () => {
  it("shows bold and the admin's own pages, and leaves any other address as text", () => {
    expect(bits("Voir **3 devis** sur /admin/quotes/D-2026-0001.")).toEqual([
      { type: "text", text: "Voir " }, { type: "bold", text: "3 devis" }, { type: "text", text: " sur " },
      { type: "link", text: "/admin/quotes/D-2026-0001" }, { type: "text", text: "." },
    ]);
    for (const s of ["https://evil.test/admin/orders", "//evil.test/admin", "javascript:/admin", "x/admin"]) expect(bits(s), s).toEqual([{ type: "text", text: s }]);
  });
});
