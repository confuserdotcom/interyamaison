import { expect, it } from "vitest";
import { movesFor } from "./moves";

it("offers each role only the stock moves the database lets it make (CON-324)", () => {
  expect(movesFor("staff")).toEqual(["receive", "adjust", "count"]);
  expect(movesFor("artisan")).toEqual(["count", "adjust"]);
  expect(movesFor("accountant")).toEqual([]);
});
