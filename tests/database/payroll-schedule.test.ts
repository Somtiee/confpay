import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { nextCycles, type Rule } from "@/features/payroll/recurrence";
import { createDatabase } from "./harness";

const { db, person, as } = await createDatabase();
let acme: string;

const HOLIDAYS = ["2026-12-25", "2026-12-28", "2027-01-01", "2028-02-29", "2027-03-26"];
const WEEK = [1, 2, 3, 4, 5];
const calendar = { workingDays: WEEK, holidays: new Set(HOLIDAYS) };
const base: Rule = {
  frequency: "monthly",
  startsOn: "2027-01-01",
  every: 10,
  everyUnit: "day",
  firstDay: 15,
  secondDay: 31,
  monthRule: "day",
  monthDay: 31,
  monthWeek: 2,
  monthWeekday: 5,
  rolls: "none",
  cutoffDays: 0,
};
const rule = (changes: Partial<Rule>): Rule => ({ ...base, ...changes });
const noDaysOff = { workingDays: [1, 2, 3, 4, 5, 6, 7], holidays: new Set<string>() };
const dates = (changes: Partial<Rule>, from: string, count: number, days = noDaysOff) =>
  nextCycles(rule(changes), days, from, count).map(({ payDate }) => payDate);

/** What a plan row has to say for a rule. */
const columns = (from: Rule) => ({
  frequency: from.frequency,
  starts_on: from.startsOn,
  every: from.every,
  every_unit: from.everyUnit,
  first_day: from.firstDay,
  second_day: from.secondDay,
  month_rule: from.monthRule,
  month_day: from.monthDay,
  month_week: from.monthWeek,
  month_weekday: from.monthWeekday,
  rolls: from.rolls,
  cutoff_days: from.cutoffDays,
});

async function databaseCycles(from: Rule, today: string, count: number) {
  const { rows } = await db.query<{ cycle: string; pay: string; cutoff: string }>(
    `select c.cycle_date::text as cycle, c.pay_date::text as pay, c.cutoff_date::text as cutoff
     from private.plan_cycles(
       jsonb_populate_record(null::payroll_plans, $1::jsonb || jsonb_build_object('organisation_id', $2::text)),
       $3, $4, $5) c`,
    [JSON.stringify(columns(from)), acme, from.startsOn, today, count],
  );
  return rows.map((row) => ({
    cycleDate: row.cycle,
    payDate: row.pay,
    cutoffDate: row.cutoff,
  }));
}

beforeAll(async () => {
  const owner = await person("Olu");
  const [made] = await as<{ id: string }>(
    owner,
    "select create_organisation('Acme', 'test') as id",
  );
  acme = made!.id;
  await as(owner, "select save_payroll_calendar($1, 'UTC', $2, $3)", [
    acme,
    WEEK,
    JSON.stringify(HOLIDAYS.map((day) => ({ day, name: "Closed" }))),
  ]);
});

describe("pay dates", () => {
  it("repeats every week and every two weeks from the first one", () => {
    expect(dates({ frequency: "weekly", startsOn: "2027-01-08" }, "2027-01-01", 3)).toEqual([
      "2027-01-08",
      "2027-01-15",
      "2027-01-22",
    ]);
    // A year later it still falls on the same Fridays, not on the ones between.
    expect(dates({ frequency: "fortnightly", startsOn: "2026-01-02" }, "2027-01-05", 2)).toEqual([
      "2027-01-15",
      "2027-01-29",
    ]);
  });

  it("pays twice a month, also in February", () => {
    expect(dates({ frequency: "twice_monthly", secondDay: 30 }, "2027-02-01", 4)).toEqual([
      "2027-02-15",
      "2027-02-28",
      "2027-03-15",
      "2027-03-30",
    ]);
  });

  it("goes back to the 31st after a shorter month, and knows leap years", () => {
    expect(dates({}, "2028-01-01", 4)).toEqual([
      "2028-01-31",
      "2028-02-29",
      "2028-03-31",
      "2028-04-30",
    ]);
    expect(dates({ monthDay: 29 }, "2027-02-01", 1)).toEqual(["2027-02-28"]);
    expect(dates({ frequency: "weekly", startsOn: "2028-02-25" }, "2028-02-26", 1)).toEqual([
      "2028-03-03",
    ]);
  });

  it("finds the last working day and weekdays of a month", () => {
    // 31 January 2027 is a Sunday; Good Friday is on the 26th of March.
    expect(dates({ monthRule: "last_working_day" }, "2027-01-01", 1, calendar)).toEqual([
      "2027-01-29",
    ]);
    expect(dates({ monthRule: "weekday" }, "2027-01-01", 2)).toEqual(["2027-01-08", "2027-02-12"]);
    expect(dates({ monthRule: "weekday", monthWeek: 5 }, "2027-01-01", 2)).toEqual([
      "2027-01-29",
      "2027-02-26",
    ]);
  });

  it("repeats every so many days or months", () => {
    expect(dates({ frequency: "custom", startsOn: "2028-02-25" }, "2028-01-01", 2)).toEqual([
      "2028-02-25",
      "2028-03-06",
    ]);
    expect(
      dates(
        { frequency: "custom", startsOn: "2026-11-30", every: 3, everyUnit: "month" },
        "2027-01-01",
        3,
      ),
    ).toEqual(["2027-02-28", "2027-05-30", "2027-08-30"]);
  });

  it("moves away from weekends and holidays, either way, and sets the cut-off before it", () => {
    const christmas: Partial<Rule> = { startsOn: "2026-12-01", monthDay: 25, cutoffDays: 2 };
    expect(nextCycles(rule({ ...christmas, rolls: "before" }), calendar, "2026-12-01", 1)).toEqual([
      { cycleDate: "2026-12-25", payDate: "2026-12-24", cutoffDate: "2026-12-22" },
    ]);
    // Friday and Monday are holidays, with the weekend between them.
    expect(nextCycles(rule({ ...christmas, rolls: "after" }), calendar, "2026-12-01", 1)).toEqual([
      { cycleDate: "2026-12-25", payDate: "2026-12-29", cutoffDate: "2026-12-23" },
    ]);
  });

  it("shows nothing for a rule that does not hold together", () => {
    for (const wrong of [
      { startsOn: "2027-02-30" },
      { frequency: "custom", every: 1 },
      { frequency: "twice_monthly", firstDay: 28 },
      { frequency: "twice_monthly", firstDay: 10, secondDay: 10 },
      { monthDay: 32 },
      { cutoffDays: 16 },
    ] satisfies Partial<Rule>[]) {
      expect(dates(wrong, "2027-01-01", 3)).toEqual([]);
    }
  });
});

describe("the database and the browser", () => {
  const rolls = ["before", "after", "none"] as const;
  const kinds: Partial<Rule>[] = [
    { frequency: "weekly" },
    { frequency: "fortnightly" },
    { frequency: "custom", every: 10 },
    { frequency: "custom", every: 45 },
    { frequency: "custom", every: 1, everyUnit: "month" },
    { frequency: "custom", every: 3, everyUnit: "month" },
    { frequency: "twice_monthly", firstDay: 1, secondDay: 15 },
    { frequency: "twice_monthly", firstDay: 15, secondDay: 31 },
    { frequency: "twice_monthly", firstDay: 27, secondDay: 28 },
    ...[1, 28, 29, 30, 31].map((monthDay) => ({ monthDay })),
    { monthRule: "last_day" as const },
    { monthRule: "last_working_day" as const },
    ...[1, 4, 5].flatMap((monthWeek) =>
      [1, 5, 7].map((monthWeekday) => ({ monthRule: "weekday" as const, monthWeek, monthWeekday })),
    ),
  ];

  it("agree on two years of every kind of schedule", async () => {
    for (const kind of kinds) {
      for (const [index, startsOn] of ["2026-10-31", "2027-12-29"].entries()) {
        const tried = rule({ ...kind, startsOn, rolls: rolls[index + 1]!, cutoffDays: index * 3 });
        const today = index === 0 ? "2026-12-20" : "2027-06-01";
        expect(await databaseCycles(tried, today, 30), JSON.stringify(kind)).toEqual(
          nextCycles(tried, calendar, today, 30),
        );
      }
      const early = rule({ ...kind, startsOn: "2026-11-30", rolls: "before", cutoffDays: 5 });
      expect(await databaseCycles(early, "2026-12-24", 12), JSON.stringify(kind)).toEqual(
        nextCycles(early, calendar, "2026-12-24", 12),
      );
    }
  }, 60_000);

  it("prepare a run when the day begins where the organisation is, whatever its clocks do", async () => {
    const zoneOf = async (zone: string, startsOn: string) => {
      await db.query("update payroll_calendars set time_zone = $1", [zone]);
      const { rows } = await db.query<{ at: Date }>(
        `select c.run_at as at from private.plan_cycles(
           jsonb_populate_record(null::payroll_plans, $1::jsonb || jsonb_build_object('organisation_id', $2::text)),
           $3, $3, 1) c`,
        [JSON.stringify(columns(rule({ frequency: "weekly", startsOn }))), acme, startsOn],
      );
      return rows[0]!.at.toISOString();
    };
    expect(await zoneOf("Africa/Lagos", "2027-01-04")).toBe("2027-01-03T23:00:00.000Z");
    expect(await zoneOf("America/New_York", "2027-01-04")).toBe("2027-01-04T05:00:00.000Z");
    // After the clocks change in March the same midnight is an hour earlier.
    expect(await zoneOf("America/New_York", "2027-03-15")).toBe("2027-03-15T04:00:00.000Z");
    // In Beirut the clocks go forward at midnight, so that midnight does not exist.
    expect(await zoneOf("Asia/Beirut", "2027-03-28")).toBe("2027-03-27T22:00:00.000Z");
    await db.query("update payroll_calendars set time_zone = 'UTC'");
  });

  it("refuse a rule with a part missing", async () => {
    for (const wrong of [
      { frequency: "custom", every: null },
      { frequency: "custom", every_unit: null },
      { frequency: "twice_monthly", first_day: null },
      { frequency: "monthly", month_rule: null },
      { frequency: "monthly", month_rule: "day", month_day: null },
      { frequency: "monthly", month_rule: "weekday", month_week: null },
      { frequency: "monthly", month_rule: "sometimes" },
      { frequency: "daily" },
    ]) {
      await expect(
        db.query(
          `insert into payroll_plans select * from jsonb_populate_record(null::payroll_plans, $1)`,
          [
            JSON.stringify({
              ...columns(base),
              id: randomUUID(),
              organisation_id: acme,
              name: "Wrong",
              asset: "cUSDCMock",
              status: "active",
              required_approvals: 1,
              separate_approver: false,
              resumes_from: "2027-01-01",
              created_at: "2027-01-01",
              updated_at: "2027-01-01",
              ...wrong,
            }),
          ],
        ),
        JSON.stringify(wrong),
      ).rejects.toThrow(/payroll_plans/);
    }
  });
});
