import { expect, test, vi } from "vitest";
import { cutPage, pageFrom, readPage } from "./pages";

test("an address asks for a page, and anything else means the first", () => {
  expect(pageFrom("3")).toBe(3);
  expect(pageFrom(["2", "9"])).toBe(2);
  for (const odd of [undefined, "", "0", "-1", "1.5", "two", "1e9", "Infinity"]) {
    expect(pageFrom(odd)).toBe(1);
  }
});

test("a list that is here is cut, and past the end means its last page", () => {
  const rows = Array.from({ length: 23 }, (_, index) => index);
  expect(cutPage(rows, 2, 10)).toEqual({ rows: rows.slice(10, 20), total: 23, page: 2 });
  expect(cutPage(rows, 99, 10)).toEqual({ rows: [20, 21, 22], total: 23, page: 3 });
  expect(cutPage([], 4, 10)).toEqual({ rows: [], total: 0, page: 1 });
});

/** Answers like the database does: refuses to start past the end, without a count. */
const table = (length: number) =>
  vi.fn(async (from: number, to: number) =>
    from > 0 && from >= length
      ? { data: null, error: { code: "PGRST103", message: "Range" }, count: null }
      : {
          data: Array.from({ length }, (_, index) => index).slice(from, to + 1),
          error: null,
          count: length,
        },
  );

test("asks the database for one page only", async () => {
  const read = table(23);
  await expect(readPage(2, 10, read, "No")).resolves.toMatchObject({ total: 23, page: 2 });
  expect(read.mock.calls).toEqual([[10, 19]]);
});

test("a page past the end becomes one that exists", async () => {
  await expect(readPage(9, 10, table(23), "No")).resolves.toMatchObject({ page: 1, total: 23 });
  await expect(readPage(9, 10, table(0), "No")).resolves.toEqual({ rows: [], total: 0, page: 1 });
});

test("another problem is not hidden", async () => {
  const read = async () => ({ data: null, error: { message: "Down" }, count: null });
  await expect(readPage(1, 10, read, "Could not load it")).rejects.toThrow("Could not load it");
});
