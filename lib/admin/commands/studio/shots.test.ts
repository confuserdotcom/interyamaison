import { describe, expect, it, vi } from "vitest";
import { fakeCtx } from "@/tests/commands/fakeCtx";
import { execute } from "../execute";
import { queueShot, shotStatus } from "./shots";

const image = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/ai/jobs", () => ({ runJob: vi.fn() }));
vi.mock("@/lib/ai/index", () => ({ imageAI: () => (image.on ? {} : null) }));

const JOB = "44444444-4444-4444-8444-444444444444";
const shot = { source: "https://db.example.co/x.jpg", prompt: "  a mirror on a wall  ", angle: "front" };

describe("studio.queue_shot", () => {
  it("queues the picture under the person's name and answers the job", async () => {
    const f = fakeCtx({ role: "staff", answers: [{ data: { id: JOB } }] });
    expect(await execute(queueShot, shot, f.ctx)).toEqual({ ok: true, value: { job: JOB } });
    // the picture starts after the answer, whoever asked (the screen or the assistant)
    expect(f.deferred).toHaveLength(1);
    expect(f.queries[0].calls[0][1][0]).toEqual({ kind: "studio_shot", input: { prompt: "a mirror on a wall", source: shot.source, angle: "front" }, created_by: f.ctx.staff!.id });
  });

  it("says when no image key is set, and queues nothing", async () => {
    image.on = false;
    const f = fakeCtx();
    expect(await execute(queueShot, shot, f.ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("Aucune clé d’images") });
    expect(f.queries).toHaveLength(0);
    image.on = true;
  });

  it("refuses an empty prompt or a source that was never stored", async () => {
    expect(await execute(queueShot, { ...shot, prompt: "  " }, fakeCtx().ctx)).toEqual({ ok: false, invalid: "Prompt vide." });
    expect(await execute(queueShot, { ...shot, source: "data:image/png;base64,AA" }, fakeCtx().ctx)).toMatchObject({ ok: false, invalid: expect.stringContaining("photo de départ") });
  });

  it("says when the queue is down", async () => {
    expect(await execute(queueShot, shot, fakeCtx({ answers: [{ error: { message: "down" } }] }).ctx)).toMatchObject({ ok: false, failed: expect.stringContaining("File d’attente") });
  });

  it("is refused to the artisan", async () => {
    expect(await execute(queueShot, shot, fakeCtx({ role: "artisan" }).ctx)).toEqual({ ok: false, refused: "denied" });
  });
});

describe("studio.shot_status", () => {
  it("reads only real job ids, 20 at most, and asks nothing for none", async () => {
    const none = fakeCtx();
    expect(await execute(shotStatus, { ids: ["nope"] }, none.ctx)).toEqual({ ok: true, value: [] });
    expect(none.queries).toHaveLength(0);

    const f = fakeCtx({ answers: [{ data: [{ id: JOB, status: "done", result_url: "https://x/y.jpg", error: null, provider: "gemini" }] }] });
    const o = await execute(shotStatus, { ids: [...Array(25)].map(() => JOB) }, f.ctx);
    expect(o).toEqual({ ok: true, value: [{ id: JOB, status: "done", url: "https://x/y.jpg", error: undefined, provider: "gemini" }] });
    expect((f.queries[0].calls.find(([m]) => m === "in")![1][1] as string[]).length).toBe(20);
  });
});
