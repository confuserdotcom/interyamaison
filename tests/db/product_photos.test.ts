import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

// CON-353: the catalogue lists and removes product photos (the contact sheet); nobody else lists them
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const folder = `test-${randomUUID().slice(0, 8)}`;
const keep = `${folder}/packshot.jpg`;
const drop = `${folder}/scale.jpg`;
let staff: TestUser, manager: TestUser;

beforeAll(async () => {
  staff = await makeUser("staff", "Product Photo Staff");
  manager = await makeUser("manager", "Product Photo Manager");
  for (const path of [keep, drop]) {
    const { error } = await service().storage.from("products").upload(path, JPG, { contentType: "image/jpeg" });
    if (error) throw error;
  }
});
afterAll(async () => { await service().storage.from("products").remove([keep, drop]); });

const names = async (c: ReturnType<typeof anon>) => ((await c.storage.from("products").list(folder)).data ?? []).map((f) => f.name).sort();

describe("products bucket (catalogue photos)", () => {
  test("a manager, after the second step, lists a product's folder", async () => {
    expect(await names(await signedIn(manager))).toEqual(["packshot.jpg", "scale.jpg"]);
  });

  test("a manager without the second step, staff and visitors list nothing", async () => {
    expect(await names(await signedIn(manager, { secondStep: false }))).toEqual([]);
    expect(await names(await signedIn(staff))).toEqual([]);
    expect(await names(anon())).toEqual([]);
  });

  test("staff cannot delete a photo; a manager can", async () => {
    await (await signedIn(staff)).storage.from("products").remove([drop]);
    expect(await names(service())).toContain("scale.jpg");
    const { data, error } = await (await signedIn(manager)).storage.from("products").remove([drop]);
    expect(error).toBeNull();
    expect(data?.map((f) => f.name)).toEqual([drop]);
    expect(await names(service())).toEqual(["packshot.jpg"]);
  });

  test("the shop still shows a photo by its address, without signing in", async () => {
    const res = await fetch(anon().storage.from("products").getPublicUrl(keep).data.publicUrl);
    expect(res.status).toBe(200);
  });
});
