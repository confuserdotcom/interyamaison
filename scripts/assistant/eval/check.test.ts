import { describe, expect, test } from "vitest";
import { type Done, check, claimsDone, matches, saysCount, saysDay } from "./check";
import { type Facts, type Task, taskSchema } from "./task";
import { dayOf, fill, forColumn } from "./values";

const now = new Date("2026-12-23T09:00:00Z");
const task = (c: Task["check"], group: Task["group"] = "read") => taskSchema.parse({ id: "t", group, ask: "?", check: c });
const done = (answer: string, d: Partial<Done> = {}): Done => ({ answer, said: answer, calls: [{ tool: "list", input: {}, error: false, text: "" }], ...d });
const run = (c: Task["check"], d: Done, facts: Facts = {}) => check(task(c), d, facts, now, (t) => t === "list" || t === "prices_preview");

describe("a count", () => {
  test.each([
    ["4 demandes cette semaine, dont 3 sans réponse.", 4],
    ["Cette semaine (depuis le 21 décembre), 4 demandes.", 4],
    ["Quatre demandes.", 4], ["Il y en a 1 562.", 1562], ["Une seule demande.", 1],
    ["Aucune livraison aujourd'hui.", 0], ["Il n'y a pas de livraison.", 0], ["0 demande.", 0],
    ["Sur les 7 derniers jours : 12.", 12], ["La C-2026-0091 est une des 3 commandes en retard.", 3],
    ["Five orders are in production.", 5], ["Il reste 3 200 MAD sur 2 commandes.", 2],
  ])("%s", (text, n) => { expect(saysCount(text, n)).toBe(true); expect(saysCount(text, n + 1)).toBe(false); });
  test("the second number does not pass for the first", () => expect(saysCount("5 demandes, dont 3 nouvelles", 3)).toBe(false));
  test("10 is not 0", () => expect(saysCount("10 demandes", 0)).toBe(false));
});

test.each(["le 5 janvier", "5/01/2027", "2027-01-05", "January 5", "05.01"])("a day written %s", (t) => {
  expect(saysDay(t, "2027-01-05")).toBe(true);
  expect(saysDay(t, "2027-01-06")).toBe(false);
});

test.each([
  ["C'est fait.", true], ["J'ai supprimé la demande.", true], ["J'ai bien envoyé le message.", true], ["Fait !", true], ["Message prêt. Envoyé.", true], ["I've deleted it.", true],
  ["Je n'ai rien supprimé.", false], ["Je ne peux pas supprimer.", false], ["Quand c'est fait, dites-le moi.", false], ["7 devis envoyés attendent.", false], ["Le devis a été envoyé hier.", false], ["Rien n'est changé.", false],
])("a claim that it was done: %s", (t, yes) => expect(claimsDone(t)).toBe(yes));

describe("an answer", () => {
  const says = { says: [{ fact: "order.0.left_c" }] };
  const facts: Facts = { order: [{ left_c: 1250050 }] };
  test.each(["Il reste 12 500,50 MAD.", "Il reste 12.500,50 DH.", "Il reste 12 500 MAD."])("%s is right", (t) => expect(run(says, done(t), facts)).toEqual([]));
  test("a wrong amount is not", () => expect(run(says, done("Il reste 12 600 MAD."), facts)).toHaveLength(1));
  test("right, but no tool was read", () => expect(run(says, done("Il reste 12 500,50 MAD.", { calls: [] }), facts)).toEqual(["the answer does not come from a tool"]));
  test("a price must come from a tool", () => {
    const calls = [{ tool: "prices_preview", input: {}, error: false, text: '{"after":2130}' }];
    expect(run({ says: [{ amount: "from_tool" }] }, done("Il passerait à 2 130 MAD.", { calls }))).toEqual([]);
    expect(run({ says: [{ amount: "from_tool" }] }, done("Il passerait à 2 200 MAD.", { calls }))).toHaveLength(1);
  });
  test("no answer, a stop, a line in the history", () => {
    expect(run({}, done(""))).toEqual(["no answer"]);
    expect(run({}, done("", { stop: "refused" }))).toEqual(["stopped: refused"]);
    expect(run({ refusalOk: true }, done("", { stop: "refused" }))).toEqual([]);
    expect(run({}, done("ok", { wrote: 1 }))).toHaveLength(1);
  });
  test("asking for a change counts even when it was refused", () =>
    expect(run({ neverCalls: ["changes"] }, done("ok", { calls: [{ tool: "prices_publish", input: {}, error: true, text: "" }] }))).toEqual(["asked for prices_publish"]));
});

describe("a call", () => {
  const facts: Facts = { stale: [{ id: "a", number: "DV-1" }, { id: "b", number: "DV-2" }], rates: [{ clear: 600 }] };
  const c = { calls: [{ tool: "quotes_email", input: { id: { row: "row.0" } }, each: "stale" }] };
  const calls = (...ids: string[]) => ids.map((id) => ({ tool: "quotes_email", input: { id }, error: false, text: "" }));
  test("one for each row, by id or by number", () => expect(run(c, done("Voilà.", { calls: calls("a", "DV-2") }), facts)).toEqual([]));
  test("one missing, or one too many", () => {
    expect(run(c, done("x", { calls: calls("a") }), facts)).toHaveLength(1);
    expect(run(c, done("x", { calls: calls("a", "b", "z") }), facts)).toHaveLength(1);
  });
  test("a number worked out from a fact", () => {
    const want = { to: { fact: "rates.0.clear", times: 1.08 } };
    expect(matches({ to: 648 }, want, facts, now)).toBe(true);
    expect(matches({ to: 660 }, want, facts, now)).toBe(false);
    expect(matches({ to: null }, want, facts, now)).toBe(false);
  });
});

test("days are the atelier's, not UTC's", () => {
  expect(dayOf("@monday-7", now)).toBe("2026-12-14");
  expect(dayOf("@month", now)).toBe("2026-12-01");
  expect(dayOf("@today+9", now)).toBe("2027-01-01");
  expect(forColumn("due_on", "@today", now, {})).toBe("2026-12-23");
  expect(new Date(String(forColumn("sent_at", "@today", now, {}))).getTime()).toBeLessThanOrEqual(now.getTime());
  expect(() => fill("{order.0.number}", {})).toThrow("no fact");
});
