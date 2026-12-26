import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "./csv";

it("quotes what would break a row", () => {
  expect(
    toCsv([
      ["Name", "Note"],
      ['Ada "Al" Obi', "one, two"],
    ]),
  ).toBe('Name,Note\r\n"Ada ""Al"" Obi","one, two"');
});

it("stops a name from running as a spreadsheet formula", () => {
  expect(toCsv([["=HYPERLINK(1)", "+1", "@x", "0xabc"]])).toBe("'=HYPERLINK(1),'+1,'@x,0xabc");
});

describe("parseCsv", () => {
  it("reads quotes, any line ending and a byte order mark", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz", 2 \r\n\r\n,\n3,4')).toEqual([
      ["a", "b"],
      ['x, "y"\nz', "2"],
      ["3", "4"],
    ]);
  });

  it("follows the separator of the first line", () => {
    expect(parseCsv("a;b\n1,5;2")).toEqual([
      ["a", "b"],
      ["1,5", "2"],
    ]);
    expect(parseCsv("a\tb\n1\t2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("reads back what toCsv wrote, and gives up on an open quote", () => {
    const rows = [["na,me"], ['"q"\nr'], ["plain"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(parseCsv('a\n"b')).toBeNull();
  });
});
