// The "room-sets" bucket (ADR 0003): anyone reads, only the service key writes.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0]);
const BUCKET = "room-sets";
const path = `test-${randomUUID()}.glb`;
let staff: TestUser;
let manager: TestUser;

beforeAll(async () => {
  staff = await makeUser("staff", "Room Sets Staff");
  manager = await makeUser("manager", "Room Sets Manager");
  const { error } = await service().storage.from(BUCKET).upload(path, GLB, { contentType: "model/gltf-binary", cacheControl: "31536000" });
  if (error) throw error;
});

afterAll(async () => {
  await service().storage.from(BUCKET).remove([path, `anon-${path}`, `staff-${path}`, `manager-${path}`]);
});

describe("room-sets bucket", () => {
  test("is public: the studio downloads a set without signing in", async () => {
    const { data } = anon().storage.from(BUCKET).getPublicUrl(path);
    const res = await fetch(data.publicUrl);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(GLB);
  });

  test("a visitor cannot upload, replace or delete a set", async () => {
    const up = await anon().storage.from(BUCKET).upload(`anon-${path}`, GLB, { contentType: "model/gltf-binary" });
    expect(up.error).not.toBeNull();
    const over = await anon().storage.from(BUCKET).upload(path, new Uint8Array([1]), { contentType: "model/gltf-binary", upsert: true });
    expect(over.error).not.toBeNull();
    await anon().storage.from(BUCKET).remove([path]);
    const still = await service().storage.from(BUCKET).download(path);
    expect(still.error).toBeNull();
  });

  test("staff and managers cannot upload either: only the publish script, with the service key", async () => {
    for (const [who, u] of [["staff", staff], ["manager", manager]] as const) {
      const c = await signedIn(u);
      const up = await c.storage.from(BUCKET).upload(`${who}-${path}`, GLB, { contentType: "model/gltf-binary" });
      expect(up.error, who).not.toBeNull();
      await c.storage.from(BUCKET).remove([path]);
    }
    const still = await service().storage.from(BUCKET).download(path);
    expect(still.error).toBeNull();
  });

  test("only room set files are accepted", async () => {
    const { error } = await service().storage.from(BUCKET).upload(`x-${randomUUID()}.html`, new Uint8Array([60]), { contentType: "text/html" });
    expect(error).not.toBeNull();
  });
});
