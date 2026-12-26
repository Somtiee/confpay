import { describe, expect, it } from "vitest";
import { isIsoDate, monthGrid, type PaySchedule, payDates, suggestFirstDate } from "./schedule";

const schedule = (changes: Partial<PaySchedule>): PaySchedule => ({
  cadence: "monthly",
  first: "2027-01-31",
  everyDays: 10,
  avoidWeekends: false,
  ...changes,
});

describe("payDates", () => {
  it("keeps the chosen day of the month and shortens it only where the month is short", () => {
    expect(payDates(schedule({}), 4)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
    ]);
  });

  it("pays on the 15th and the last day, starting from the chosen date", () => {
    expect(payDates(schedule({ cadence: "twice_monthly", first: "2027-01-20" }), 4)).toEqual([
      "2027-01-31",
      "2027-02-15",
      "2027-02-28",
      "2027-03-15",
    ]);
  });

  it.each([
    ["weekly", ["2027-12-27", "2028-01-03", "2028-01-10"]],
    ["fortnightly", ["2027-12-27", "2028-01-10", "2028-01-24"]],
    ["custom", ["2027-12-27", "2028-01-06", "2028-01-16"]],
  ] as const)("repeats a %s cycle across the new year", (cadence, expected) => {
    expect(payDates(schedule({ cadence, first: "2027-12-27" }), 3)).toEqual(expected);
  });

  it("moves weekend dates to the Friday before without shifting the ones after", () => {
    // 31 January and 28 February 2027 are Sundays.
    expect(payDates(schedule({ avoidWeekends: true }), 3)).toEqual([
      "2027-01-29",
      "2027-02-26",
      "2027-03-31",
    ]);
  });

  it("gives nothing for a date or an interval that makes no sense", () => {
    expect(payDates(schedule({ first: "2027-02-30" }), 3)).toEqual([]);
    expect(payDates(schedule({ first: "" }), 3)).toEqual([]);
    expect(payDates(schedule({ cadence: "custom", everyDays: 0 }), 3)).toEqual([]);
    expect(payDates(schedule({ cadence: "custom", everyDays: Number.NaN }), 3)).toEqual([]);
  });
});

it("recognises real calendar dates only", () => {
  expect(isIsoDate("2028-02-29")).toBe(true);
  expect(isIsoDate("2027-02-29")).toBe(false);
  expect(isIsoDate("29/02/2028")).toBe(false);
});

it("lays a month out in whole weeks from Monday", () => {
  const february = monthGrid(2027, 1);
  expect(february).toHaveLength(4);
  expect(february[0]![0]).toBe("2027-02-01");
  const january = monthGrid(2027, 0);
  expect(january[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
  expect(january.every((week) => week.length === 7)).toBe(true);
});

it("suggests the coming Friday, or the end of the month", () => {
  expect(suggestFirstDate("2027-01-01", "weekly")).toBe("2027-01-01");
  expect(suggestFirstDate("2027-01-02", "fortnightly")).toBe("2027-01-08");
  expect(suggestFirstDate("2028-02-03", "monthly")).toBe("2028-02-29");
});
