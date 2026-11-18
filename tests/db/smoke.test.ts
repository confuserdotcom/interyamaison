import { expect, test } from "vitest";
import { service } from "./clients";

test("local Supabase answers", async () => {
  const { error } = await service().auth.admin.listUsers({ perPage: 1 });
  expect(error).toBeNull();
});
