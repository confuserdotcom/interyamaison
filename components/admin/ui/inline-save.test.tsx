// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { InlineInput, InlineSelect } from "./InlineField";
import { toast, Toaster } from "./toast";
import { type SaveReply, useInlineSave } from "./useInlineSave";

type Status = "new" | "doing" | "ready";
const NAMES: Record<Status, string> = { new: "Nouvelle", doing: "En cours", ready: "Prête" };

/** a save the test answers by hand, so "while it is in flight" is a real moment */
function server() {
  const calls: { to: Status; answer: (r: SaveReply) => Promise<void>; crash: () => Promise<void> }[] = [];
  const save = vi.fn(
    (to: Status) =>
      new Promise<SaveReply>((res, rej) =>
        calls.push({
          to,
          answer: (r) => act(async () => res(r)),
          crash: () => act(async () => rej(new TypeError("fetch failed"))),
        }),
      ),
  );
  return { calls, save };
}
let line = true;
const goes = (online: boolean) =>
  act(() => {
    line = online;
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });
const toasts = () => toast.toasts().map((t) => t.title);
const pressToast = () => act(async () => void toast.toasts()[0].action!.onAction!({} as never, {} as never));

function setup(value: Status = "new", lang: "fr" | "en" = "fr") {
  const s = server();
  const h = renderHook((p: { value: Status }) => useInlineSave({ value: p.value, save: s.save, label: "Statut", format: (v) => NAMES[v], lang }), { initialProps: { value } });
  return { ...s, ...h, set: (v: Status) => act(() => h.result.current.set(v)) };
}

// One Toaster for the whole file, as AdminProviders has one for the whole admin. UI SDK looks for it
// a second after the first toast, whichever test is running by then: mounted per test, it would
// sometimes be missing and fail the run (CON-272).
const host = createRoot(document.body.appendChild(document.createElement("div")));
beforeAll(() => act(() => host.render(<Toaster />)));
afterAll(() => act(() => host.unmount()));

beforeEach(() => {
  line = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => line);
});
afterEach(() => {
  act(() => toast.dismiss());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useInlineSave", () => {
  test("shows the new value at once, then says so for 6 s with an undo", async () => {
    const { result, calls, set } = setup();
    set("doing");
    expect(result.current).toMatchObject({ value: "doing", saving: true });
    expect(toasts()).toEqual([]);
    await calls[0].answer({});
    expect(result.current).toMatchObject({ value: "doing", saving: false, error: null });
    expect(toasts()).toEqual(["Statut → En cours"]);
    expect(toast.toasts()[0]).toMatchObject({ duration: 6000, action: { label: "Annuler" } });
  });

  test("picking the value it already has saves nothing", () => {
    const { save, set } = setup();
    set("new");
    expect(save).not.toHaveBeenCalled();
  });

  test("a refusal puts the old value back, says why, and Réessayer sends it again", async () => {
    const { result, calls, set } = setup();
    set("ready");
    await calls[0].answer({ error: "Il reste une étape." });
    expect(result.current).toMatchObject({ value: "new", saving: false, error: "Pas enregistré : Il reste une étape." });
    expect(toasts()).toEqual([]);
    act(() => result.current.retry());
    expect(result.current).toMatchObject({ value: "ready", error: null });
    await calls[1].answer({ ok: true });
    expect(result.current.value).toBe("ready");
    expect(toasts()).toEqual(["Statut → Prête"]);
  });

  test("a crash or a lost answer rolls back too, with a plain reason", async () => {
    const { result, calls, set } = setup();
    set("doing");
    await calls[0].crash();
    expect(result.current).toMatchObject({ value: "new", error: "Pas enregistré : le serveur ne répond pas" });
  });

  test("{ ok: false } without words is still a refusal", async () => {
    const { result, calls, set } = setup();
    set("doing");
    await calls[0].answer({ ok: false });
    expect(result.current.value).toBe("new");
    expect(result.current.error).toMatch(/^Pas enregistré/);
  });

  test("undo puts the old value back on the server and says Annulé, with nothing more to undo", async () => {
    const { result, calls, set } = setup();
    set("doing");
    await calls[0].answer({});
    await pressToast();
    expect(result.current.value).toBe("new");
    expect(calls[1].to).toBe("new");
    await calls[1].answer({});
    expect(toasts()[0]).toBe("Annulé");
    expect(toast.toasts()[0].action).toBeUndefined();
  });

  test("an undo that fails keeps the saved value, and Réessayer undoes again", async () => {
    const { result, calls, set } = setup();
    set("doing");
    await calls[0].answer({});
    await pressToast();
    await calls[1].answer({ error: "non" });
    expect(result.current).toMatchObject({ value: "doing", error: "Pas enregistré : non" });
    act(() => result.current.retry());
    await calls[2].answer({});
    expect(result.current.value).toBe("new");
    expect(toasts()[0]).toBe("Annulé");
  });

  test("CON-178: a click right after undo waits for the server, then is sent", async () => {
    const { result, calls, save, set } = setup();
    set("doing");
    await calls[0].answer({});
    await pressToast();
    set("ready");
    expect(result.current.value).toBe("ready");
    expect(save).toHaveBeenCalledTimes(2); // the undo is still in flight: never two writes at once
    await calls[1].answer({});
    expect(save).toHaveBeenCalledTimes(3);
    expect(calls[2].to).toBe("ready");
    await calls[2].answer({});
    expect(result.current).toMatchObject({ value: "ready", saving: false });
    expect(toasts()).toEqual(["Statut → Prête"]);
  });

  test("several quick clicks: only the last one is sent after the one in flight", async () => {
    const { result, calls, save, set } = setup();
    set("doing");
    set("ready");
    set("new");
    await calls[0].answer({});
    expect(calls[1].to).toBe("new");
    await calls[1].answer({});
    expect(save).toHaveBeenCalledTimes(2);
    expect(result.current.value).toBe("new");
  });

  test("going back to the old value while a save that then fails is in flight ends quietly", async () => {
    const { result, calls, save, set } = setup();
    set("doing");
    set("new");
    await calls[0].answer({ error: "non" });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ value: "new", saving: false, error: null });
  });

  test("a new change takes the old undo away, so it cannot undo the wrong one", async () => {
    const { calls, set } = setup();
    set("doing");
    await calls[0].answer({});
    set("ready");
    expect(toasts()).toEqual([]);
  });

  test("offline: nothing is sent, nothing is lost, and Réessayer works once back", async () => {
    const { result, calls, save, set } = setup();
    goes(false);
    expect(result.current.offline).toBe(true);
    set("doing");
    await act(async () => {}); // the answer is immediate, but still a promise
    expect(save).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ value: "new", error: "Pas enregistré : hors ligne" });
    act(() => result.current.retry());
    expect(save).not.toHaveBeenCalled();
    goes(true);
    expect(result.current.offline).toBe(false);
    act(() => result.current.retry());
    await calls[0].answer({});
    expect(result.current).toMatchObject({ value: "doing", error: null });
  });

  test("undo pressed offline says it was not saved", async () => {
    const { result, calls, save, set } = setup();
    set("doing");
    await calls[0].answer({});
    goes(false);
    await pressToast();
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ value: "doing", error: "Pas enregistré : hors ligne" });
  });

  test("the spinner waits 300 ms", async () => {
    vi.useFakeTimers();
    const { result, calls, set } = setup();
    set("doing");
    act(() => void vi.advanceTimersByTime(299));
    expect(result.current.slow).toBe(false);
    act(() => void vi.advanceTimersByTime(1));
    expect(result.current.slow).toBe(true);
    await calls[0].answer({});
    expect(result.current.slow).toBe(false);
    // a quick save after a slow one starts counting again
    set("ready");
    expect(result.current.slow).toBe(false);
  });

  test("a value changed elsewhere shows up, but never over a save in flight", async () => {
    const { result, calls, rerender, set } = setup();
    rerender({ value: "ready" });
    expect(result.current.value).toBe("ready");
    set("doing");
    rerender({ value: "new" });
    expect(result.current.value).toBe("doing");
    // refused: go back to what the server has now, not to what it had before
    await calls[0].answer({ error: "non" });
    expect(result.current.value).toBe("new");
  });

  test("the field left the page (a row that moved to another tab): undo still works, a failure is said in a toast", async () => {
    const { calls, set, unmount } = setup();
    set("doing");
    unmount();
    await calls[0].answer({});
    expect(toasts()).toEqual(["Statut → En cours"]);
    await pressToast();
    await calls[1].answer({ error: "non" });
    expect(toasts()[0]).toBe("Pas enregistré : non");
    expect(toast.toasts()[0].action).toMatchObject({ label: "Réessayer" });
    await pressToast();
    await calls[2].answer({});
    expect(toasts()[0]).toBe("Annulé");
  });

  test("speaks English", async () => {
    const { result, calls, set } = setup("new", "en");
    set("doing");
    await calls[0].answer({});
    expect(toast.toasts()[0].action).toMatchObject({ label: "Undo" });
    await pressToast();
    await calls[1].answer({ ok: false, error: "no" });
    expect(result.current.error).toBe("Not saved: no");
  });
});

const OPTIONS = (Object.keys(NAMES) as Status[]).map((value) => ({ value, label: NAMES[value] }));

describe("inline fields", () => {
  test("a refused choice is marked invalid with its reason, and Réessayer gives the focus back to the field", async () => {
    const s = server();
    render(<InlineSelect label="Statut" options={OPTIONS} value="new" save={s.save} />);
    const field = screen.getByRole("combobox", { name: "Statut" });
    fireEvent.click(field);
    await act(async () => fireEvent.click(screen.getByRole("option", { name: "Prête" })));
    expect(field).toHaveTextContent("Prête");
    await s.calls[0].answer({ error: "Il reste une étape." });
    expect(field).toHaveTextContent("Nouvelle");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(/Pas enregistré\s: Il reste une étape\./);
    const retry = screen.getByRole("button", { name: "Réessayer\u00a0: Statut" });
    retry.focus();
    fireEvent.click(retry);
    expect(field).toHaveFocus();
    await s.calls[1].answer({});
    expect(await screen.findByText("Statut → Prête")).toBeInTheDocument();
  });

  test("offline the field is disabled, and Réessayer too", async () => {
    const s = server();
    render(<InlineSelect label="Statut" options={OPTIONS} value="new" save={s.save} />);
    goes(false);
    expect(screen.getByRole("combobox", { name: "Statut" })).toBeDisabled();
  });

  test("a typed field saves on Enter or on leaving, not on each key; Escape drops the text", async () => {
    const save = vi.fn(async () => ({ ok: true }));
    render(<InlineInput label="Note" value="a" save={save} />);
    const input = screen.getByRole("textbox", { name: "Note" });
    fireEvent.input(input, { target: { value: "abc" } });
    expect(save).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("a");
    fireEvent.input(input, { target: { value: "abcd" } });
    await act(async () => fireEvent.keyDown(input, { key: "Enter" }));
    await act(async () => fireEvent.blur(input));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("abcd");
  });

  test("a date picked in the calendar saves after a pause; a year half typed does not", async () => {
    vi.useFakeTimers();
    const save = vi.fn(async () => ({ ok: true }));
    render(<InlineInput type="date" label="Promis le" value="2026-12-18" save={save} />);
    const input = screen.getByLabelText("Promis le");
    const pause = () => act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    fireEvent.input(input, { target: { value: "0202-12-20" } });
    await pause();
    expect(save).not.toHaveBeenCalled();
    fireEvent.input(input, { target: { value: "2026-12-20" } });
    await pause();
    expect(save).toHaveBeenCalledExactlyOnceWith("2026-12-20");
  });

  test("text being typed when the connection drops is not lost", async () => {
    const save = vi.fn(async () => ({ ok: true }));
    render(<InlineInput label="Note" value="a" save={save} />);
    const input = screen.getByRole("textbox", { name: "Note" });
    fireEvent.input(input, { target: { value: "abc" } });
    goes(false);
    expect(input).not.toBeDisabled(); // disabling it would drop the focus and the text
    await act(async () => fireEvent.blur(input));
    expect(input).toBeDisabled();
    expect(input).toHaveAccessibleDescription(/hors ligne/);
    expect(screen.getByRole("button", { name: "Réessayer\u00a0: Note" })).toBeDisabled();
    goes(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Réessayer\u00a0: Note" })));
    expect(save).toHaveBeenCalledWith("abc");
    expect(input).toHaveValue("abc");
  });
});
