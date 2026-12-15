import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

// CON-209: a client's photo is never readable straight from storage, only through a signed link
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const path = `2026-12-24/${randomUUID()}.jpg`;
let staff: TestUser;

beforeAll(async () => {
  staff = await makeUser("staff", "Photo Staff");
  const { error } = await service().storage.from("uploads").upload(path, JPG, { contentType: "image/jpeg" });
  if (error) throw error;
});
afterAll(async () => { await service().storage.from("uploads").remove([path]); });

describe("uploads bucket (client photos)", () => {
  test("is private", async () => {
    const { data } = await service().storage.getBucket("uploads");
    expect(data?.public).toBe(false);
  });
  test("a visitor cannot download a photo or list the bucket", async () => {
    const { data, error } = await anon().storage.from("uploads").download(path);
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    const { data: list } = await anon().storage.from("uploads").list("2026-12-24");
    expect(list ?? []).toHaveLength(0);
  });
  test("the old public address no longer serves it", async () => {
    const url = service().storage.from("uploads").getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).ok).toBe(false);
  });
  test("staff cannot read it directly either", async () => {
    const { data } = await (await signedIn(staff)).storage.from("uploads").download(path);
    expect(data).toBeNull();
  });
  test("a signed link from the service role does", async () => {
    const { data } = await service().storage.from("uploads").createSignedUrl(path, 60);
    expect((await fetch(data!.signedUrl)).ok).toBe(true);
  });
});
