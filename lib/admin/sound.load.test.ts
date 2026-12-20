// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

/** a fake audio context: decoding fails unless the bytes are the mp3 the server sends */
class FakeContext {
  state = "running";
  destination = {};
  decodeAudioData(a: ArrayBuffer) {
    return new TextDecoder().decode(a) === "mp3" ? Promise.resolve({}) : Promise.reject(new Error("not audio"));
  }
  createBufferSource() {
    return { connect: (n: unknown) => n, start: vi.fn(), buffer: null };
  }
  createGain() {
    return { gain: { value: 0 }, connect: (n: unknown) => n };
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("loading admin sounds", () => {
  it("fetches a sound again after a failed load, as on the sign-in page", async () => {
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("requestIdleCallback", () => 0); // no preload: this test drives the loads
    const body = ["<html>login</html>", "mp3"];
    const fetchMock = vi.fn(async () => new Response(body.shift()));
    vi.stubGlobal("fetch", fetchMock);

    const { unlockSound, play } = await import("./sound");
    unlockSound();
    play("open"); // signed out: the proxy answers with the login page
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 0));

    vi.spyOn(performance, "now").mockReturnValue(performance.now() + 1000);
    play("open"); // signed in: the real file
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});
