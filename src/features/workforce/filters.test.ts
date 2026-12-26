import { expect, it } from "vitest";
import { filterSchema, isNarrowed, NO_FILTERS, toQuery } from "./filters";

it("reads an address, and shows everyone when it makes no sense", () => {
  expect(filterSchema.parse({ q: " ada ", status: "ended", page: "3" })).toMatchObject({
    q: "ada",
    status: "ended",
    page: 3,
  });
  expect(
    filterSchema.parse({ q: ["a", "b"], status: "fired", type: ["x"], sort: "", page: "-1" }),
  ).toEqual({ ...NO_FILTERS, q: "a" });
});

it("writes back only what was chosen", () => {
  expect(toQuery(NO_FILTERS)).toBe("");
  const chosen = { ...NO_FILTERS, department: "R&D", page: 2 };
  expect(toQuery(chosen)).toBe("?department=R%26D&page=2");
  const read = Object.fromEntries(new URLSearchParams(toQuery(chosen)));
  expect(filterSchema.parse(read)).toEqual(chosen);
  expect(isNarrowed(chosen)).toBe(true);
  expect(isNarrowed({ ...NO_FILTERS, page: 4, sort: "newest" })).toBe(false);
});
