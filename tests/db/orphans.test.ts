import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { type TestUser, anon, makeUser, service, signedIn } from "./clients";

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]);
const phone = () => `+2126${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
const put = async (bucket: string, path: string) => {
  const { error } = await service().storage.from(bucket).upload(path, JPG, { contentType: "image/jpeg" });
  if (error) throw error;
};
/** what the cron would remove now (age 0 so fresh test files count) */
const orphans = async (bucket: string, older = "0 seconds") => {
  const { data, error } = await service().rpc("orphan_files", { p_bucket: bucket, p_limit: 1000, p_older: older });
  if (error) throw error;
  return data as string[];
};

let staff: TestUser;
const lone = `orders/${randomUUID()}/${randomUUID()}.jpg`;
const claimedFolder = randomUUID();
const claimed = `req/${claimedFolder}/0.jpg`;
const loneReq = `req/${randomUUID()}/0.jpg`;

beforeAll(async () => {
  staff = await makeUser("staff", "Orphan Staff");
  await put("work", lone);
  await put("request-files", claimed);
  await put("request-files", loneReq);
  const { data: req, error } = await service().rpc("submit_request", { p: { name: "Client Fichier", phone: phone(), lang: "fr", source: "contact", message: "Plan joint" } });
  if (error) throw error;
  const id = (req as { id: string }[])[0].id;
  const { error: e } = await service().from("request_files").insert({ request_id: id, path: claimed, name: "plan.jpg", kind: "image", mime: "image/jpeg", size: JPG.length });
  if (e) throw e;
});

afterAll(async () => {
  await service().storage.from("work").remove([lone]);
  await service().storage.from("request-files").remove([claimed, loneReq]);
});

describe("orphan files", () => {
  test("a file nothing points to is listed; one a row claims is not", async () => {
    expect(await orphans("work")).toContain(lone);
    const req = await orphans("request-files");
    expect(req).toContain(loneReq);
    expect(req).not.toContain(claimed);
  });

  test("a fresh upload is left alone for a day (the upload may still be under way)", async () => {
    expect(await orphans("work", "1 day")).not.toContain(lone);
    expect(await orphans("request-files", "1 day")).not.toContain(loneReq);
  });

  test("only the two swept buckets: any other name lists nothing", async () => {
    expect(await orphans("products")).toEqual([]);
    expect(await orphans("invoices")).toEqual([]);
  });

  test("only the server may ask: visitors and the team are refused", async () => {
    for (const c of [anon(), await signedIn(staff)]) {
      const { error } = await c.rpc("orphan_files", { p_bucket: "work" });
      expect(error).not.toBeNull();
    }
  });

  test("removing what is listed takes the file away and leaves the claimed one", async () => {
    const { error } = await service().storage.from("request-files").remove([loneReq]);
    expect(error).toBeNull();
    expect(await orphans("request-files")).not.toContain(loneReq);
    const { data } = await service().storage.from("request-files").download(claimed);
    expect(data).not.toBeNull();
  });
});
