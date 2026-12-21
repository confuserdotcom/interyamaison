// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

const play = vi.fn();
vi.mock("@/lib/admin/sound", () => ({ play: (n: string) => play(n), unlockSound: () => {} }));

const { SoundEffects, toastSound } = await import("./SoundEffects");
const { toast } = await import("@/components/admin/ui/toast");

afterEach(() => {
  act(() => toast.dismiss());
  play.mockClear();
});

describe("SoundEffects", () => {
  test("a toast's type picks its sound", () => {
    expect(toastSound("default")).toBe("success");
    expect(toastSound("success")).toBe("success");
    expect(toastSound("error")).toBe("caution");
    expect(toastSound("warning")).toBe("caution");
    expect(toastSound("loading")).toBeNull();
  });

  test("a new toast plays once, a refusal warns, a changed toast plays again", () => {
    render(<SoundEffects />);
    let id = "";
    act(() => { id = toast("Client bloqué"); });
    expect(play).toHaveBeenLastCalledWith("success");
    act(() => { toast.error("Le menu n'a pas pu être enregistré."); });
    expect(play).toHaveBeenLastCalledWith("caution");
    expect(play).toHaveBeenCalledTimes(2);
    // the same toast, its message changed (an inline save turned into "undone"): heard again
    act(() => { toast.update(id, "Annulé"); });
    expect(play).toHaveBeenCalledTimes(3);
  });

  test("a switch plays on or off, a control that is switched off says no", async () => {
    const { getByRole } = render(
      <>
        <SoundEffects />
        <button type="button" role="switch" aria-checked="true">Wi-Fi</button>
        <button type="button" aria-disabled="true">Envoyer</button>
      </>,
    );
    act(() => getByRole("switch").click());
    await act(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    expect(play).toHaveBeenLastCalledWith("toggle-on");
    act(() => getByRole("button", { name: "Envoyer" }).click());
    expect(play).toHaveBeenLastCalledWith("disabled");
  });

  test("a phone alert that arrives while the admin is open plays once; other messages say nothing (CON-350)", () => {
    const sw = new EventTarget();
    Object.defineProperty(navigator, "serviceWorker", { value: sw, configurable: true });
    const tell = (data: unknown) => act(() => { sw.dispatchEvent(new MessageEvent("message", { data })); });
    const { unmount } = render(<SoundEffects />);
    tell({ type: "admin-notification" });
    expect(play).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenLastCalledWith("notification");
    tell({ type: "something-else" });
    tell(null);
    expect(play).toHaveBeenCalledTimes(1);
    // once the admin is gone, nothing listens
    unmount();
    tell({ type: "admin-notification" });
    expect(play).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(navigator, "serviceWorker");
  });
});
