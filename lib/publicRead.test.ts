import { afterEach, expect, it, vi } from "vitest";
import { publicRead } from "./publicRead";

afterEach(() => vi.restoreAllMocks());

it("gives a stalled anonymous read one fresh signal within its original budget", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout")
    .mockReturnValueOnce(AbortSignal.abort(new DOMException("timeout", "TimeoutError")));
  vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValueOnce(2650);
  const read = vi.fn(async (s: AbortSignal) => s.aborted
    ? { error: { message: "TimeoutError: aborted" } }
    : { error: null, data: "live" });
  expect(await publicRead(read)).toEqual({ error: null, data: "live" });
  expect(timeout.mock.calls).toEqual([[2600], [1350]]);
});

it("does not retry ordinary failures or conceal a second timeout", async () => {
  const read = vi.fn(async () => ({ error: { message: "permission denied" } }));
  await publicRead(read);
  expect(read).toHaveBeenCalledTimes(1);
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
  const stall = vi.fn(async () => ({ error: { message: "TimeoutError" } }));
  expect((await publicRead(stall)).error.message).toBe("TimeoutError");
  expect(stall).toHaveBeenCalledTimes(2);
});
