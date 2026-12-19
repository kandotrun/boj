import { expect, it } from "vitest";
import { parseUserDate } from "../src/boj.js";

it("accept unpadded month and day in separated survey dates", () => {
  expect(parseUserDate("2024/2/9")).toEqual({ year: 2024, month: 2, day: 9 });
  expect(parseUserDate("2024-2-29")?.day).toBe(29);
  expect(parseUserDate("2023-2-29")).toBeNull();
  expect(parseUserDate("202421")).toBeNull();
});
