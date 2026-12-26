import { expect, it } from "vitest";
import { toCsv } from "./csv";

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
