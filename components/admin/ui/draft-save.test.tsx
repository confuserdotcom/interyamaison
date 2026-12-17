// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DRAFT_PAUSE_MS, type DraftReply, useDraftSave } from "./useDraftSave";

type Draft = { text: string };
type Result = { total: number };

let line = true;
const goes = (online: boolean) => act(() => { line = online; window.dispatchEvent(new Event(online ? "online" : "offline")); });

/** a server the test answers by hand, so "while it is in flight" is a real moment */
function setup() {
  const calls: { draft: Draft; version: number; answer: (r: DraftReply<Result>) => Promise<void>; crash: () => Promise<void> }[] = [];
  const save = vi.fn((draft: Draft, version: number) => new Promise<DraftReply<Result>>((res, rej) => calls.push({
    draft, version, answer: (r) => act(async () => res(r)), crash: () => act(async () => rej(new TypeError("fetch failed"))),
  })));
  const h = renderHook(() => useDraftSave<Draft, Result>({ draft: { text: "a" }, version: 3, save, lang: "fr" }));
  const type = (text: string) => act(() => h.result.current.change({ text }));
  const pause = (ms = DRAFT_PAUSE_MS) => act(async () => void vi.advanceTimersByTime(ms));
  return { calls, save, h, type, pause, now: () => h.result.current };
}

beforeEach(() => { vi.useFakeTimers(); line = true; vi.spyOn(navigator, "onLine", "get").mockImplementation(() => line); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("useDraftSave", () => {
  test("waits 800 ms after the last key, then saves once with the version it started from", async () => {
    const { calls, type, pause, now } = setup();
    type("ab");
    await pause(700);
    type("abc");
    await pause(799);
    expect(calls).toHaveLength(0);
    expect(now().clean).toBe(false);
    await pause(1);
    expect(calls.map((c) => [c.draft.text, c.version])).toEqual([["abc", 3]]);
    expect(now().phase).toBe("saving");
    await calls[0].answer({ ok: { total: 5 }, version: 4 });
    expect(now()).toMatchObject({ phase: "saved", clean: true, version: 4, result: { total: 5 }, error: null });
    expect(now().savedAt).toBe(Date.now());
  });

  test("typing while a save is in flight: one write at a time, the next one carries the new version", async () => {
    const { calls, type, pause, now } = setup();
    type("ab");
    await pause();
    type("abc");
    await pause(5000);
    expect(calls).toHaveLength(1);
    await calls[0].answer({ ok: { total: 1 }, version: 4 });
    expect(now().clean).toBe(false);
    expect(calls.map((c) => [c.draft.text, c.version])).toEqual([["ab", 3], ["abc", 4]]);
    await calls[1].answer({ ok: { total: 2 }, version: 5 });
    expect(now()).toMatchObject({ clean: true, version: 5, result: { total: 2 } });
  });

  test("typed back to what is saved: nothing is sent", async () => {
    const { calls, type, pause, now } = setup();
    type("ab");
    type("a");
    await pause(5000);
    expect(calls).toHaveLength(0);
    expect(now().clean).toBe(true);
  });

  test("refused: the reason and the line stay until it is fixed, and fixing it saves again", async () => {
    const { calls, type, pause, now } = setup();
    type("cent");
    await pause();
    await calls[0].answer({ error: "Ligne 2 : le prix n'est pas un montant.", line: 2 });
    expect(now()).toMatchObject({ phase: "failed", clean: false, line: 2, error: "Ligne 2 : le prix n'est pas un montant." });
    await pause(10_000);
    expect(calls).toHaveLength(1); // it does not hammer the server with the same mistake
    type("100");
    await pause();
    expect(calls[1]).toMatchObject({ draft: { text: "100" }, version: 3 });
  });

  test("no answer: Réessayer sends the same draft", async () => {
    const { calls, type, pause, now } = setup();
    type("ab");
    await pause();
    await calls[0].crash();
    expect(now().phase).toBe("failed");
    expect(now().error).toBeTruthy();
    act(() => now().retry());
    expect(calls[1].draft.text).toBe("ab");
  });

  test("changed elsewhere: it stops for good, and never writes over the other version", async () => {
    const { calls, type, pause, now } = setup();
    type("ab");
    await pause();
    await calls[0].answer({ conflict: "Amine vient de modifier ce devis." });
    expect(now()).toMatchObject({ phase: "conflict", clean: false, error: "Amine vient de modifier ce devis." });
    type("abc");
    act(() => now().retry());
    await pause(10_000);
    expect(calls).toHaveLength(1);
  });

  test("offline: says so without calling the server, and saves by itself once back", async () => {
    const { calls, type, pause, now } = setup();
    goes(false);
    type("ab");
    await pause();
    expect(calls).toHaveLength(0);
    expect(now().phase).toBe("failed");
    goes(true);
    expect(calls).toHaveLength(1);
  });

  test("the browser asks before losing words, but not after a conflict: Recharger is the way out", async () => {
    const { calls, type, pause } = setup();
    const asks = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
    expect(asks()).toBe(false);
    type("ab");
    expect(asks()).toBe(true);
    await pause();
    await calls[0].answer({ conflict: "Amine vient de modifier ce devis." });
    expect(asks()).toBe(false);
  });

  test("leaving the page saves what is typed at once", async () => {
    const { calls, type, h } = setup();
    type("ab");
    h.unmount();
    expect(calls.map((c) => c.draft.text)).toEqual(["ab"]);
  });
});
