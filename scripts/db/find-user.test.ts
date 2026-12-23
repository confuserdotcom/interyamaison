import { describe, expect, it } from "vitest";
import { findUser } from "./find-user.mjs";

const people = Array.from({ length: 2300 }, (_, i) => ({ id: String(i), email: `p${i}@test.local` }));
const svc = { auth: { admin: { listUsers: async ({ page, perPage }: { page: number; perPage: number }) => ({ data: { users: people.slice((page - 1) * perPage, page * perPage) }, error: null }) } } };

describe("findUser (CON-436)", () => {
  it("finds an account past the first 1,000", async () => {
    expect((await findUser(svc, "p2299@test.local"))?.id).toBe("2299");
    expect((await findUser(svc, "p0@test.local"))?.id).toBe("0");
  });
  it("says null when there is none", async () => {
    expect(await findUser(svc, "nobody@test.local")).toBeNull();
  });
  it("throws the error of the list, never 'no such account'", async () => {
    const broken = { auth: { admin: { listUsers: async () => ({ data: { users: [] }, error: new Error("down") }) } } };
    await expect(findUser(broken, "p0@test.local")).rejects.toThrow("down");
  });
});
