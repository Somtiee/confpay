/*
 * When people are paid. The same sums as private.nominal_date() and private.plan_cycles() in the
 * database, which has the last word: it prepares the runs. This copy lets the browser show the dates
 * while someone is still choosing. tests/database/payroll-schedule.test.ts compares the two.
 *
 * Everything works on calendar dates, written as yyyy-mm-dd, so it gives the same answer everywhere.
 */

export const FREQUENCIES = [
  { value: "weekly", label: "Every week" },
  { value: "fortnightly", label: "Every two weeks" },
  { value: "twice_monthly", label: "Twice a month" },
  { value: "monthly", label: "Every month" },
  { value: "custom", label: "Custom" },
] as const;
export type Frequency = (typeof FREQUENCIES)[number]["value"];

export type Rule = {
  frequency: Frequency;
  /** Weekly, fortnightly and custom schedules count from here. The others start in this month. */
  startsOn: string;
  /** Custom only: every so many days or months. */
  every: number;
  everyUnit: "day" | "month";
  /** Twice a month only. 31 is the last day of any month. */
  firstDay: number;
  secondDay: number;
  /** Monthly only. */
  monthRule: "day" | "last_day" | "last_working_day" | "weekday";
  monthDay: number;
  /** 1 to 4, or 5 for the last one. */
  monthWeek: number;
  /** 1 is Monday, 7 is Sunday. */
  monthWeekday: number;
  /** What to do when a date is no working day. */
  rolls: "before" | "after" | "none";
  /** So many working days before the pay date, the run is prepared. */
  cutoffDays: number;
};

export type WorkingCalendar = {
  /** 1 is Monday, 7 is Sunday. */
  workingDays: readonly number[];
  holidays: ReadonlySet<string>;
};

export type Cycle = {
  /** What the rule gives, before weekends and holidays move it. */
  cycleDate: string;
  payDate: string;
  cutoffDate: string;
};

const DAY = 86_400_000;
const parse = (date: string) => Date.parse(`${date}T00:00:00Z`);
const format = (time: number) => new Date(time).toISOString().slice(0, 10);
const at = (year: number, month: number, day: number) => Date.UTC(year, month, day);
const lastDayOf = (year: number, month: number) => new Date(at(year, month + 1, 0)).getUTCDate();

export const addDays = (date: string, days: number) => format(parse(date) + days * DAY);
/** 1 is Monday, 7 is Sunday. */
export const weekdayOf = (date: string) => new Date(parse(date)).getUTCDay() || 7;

export const isIsoDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(parse(value)) &&
  format(parse(value)) === value;

export const isWorkingDay = (date: string, { workingDays, holidays }: WorkingCalendar) =>
  workingDays.includes(weekdayOf(date)) && !holidays.has(date);

function nearestWorkingDay(date: string, direction: 1 | -1, calendar: WorkingCalendar) {
  for (let step = 0; step <= 60; step++) {
    const day = addDays(date, step * direction);
    if (isWorkingDay(day, calendar)) return day;
  }
  return date;
}

/** The date the rule gives for its nth cycle, from 0. */
function nominalDate(rule: Rule, n: number): string {
  const start = new Date(parse(rule.startsOn));
  const year = start.getUTCFullYear();
  /** A day a month does not have becomes its last one. */
  const inMonth = (month: number, day: number) =>
    format(at(year, month, Math.min(day, lastDayOf(year, month))));

  switch (rule.frequency) {
    case "weekly":
      return addDays(rule.startsOn, 7 * n);
    case "fortnightly":
      return addDays(rule.startsOn, 14 * n);
    case "custom":
      return rule.everyUnit === "day"
        ? addDays(rule.startsOn, rule.every * n)
        : inMonth(start.getUTCMonth() + rule.every * n, start.getUTCDate());
    case "twice_monthly":
      return inMonth(
        start.getUTCMonth() + Math.floor(n / 2),
        n % 2 === 0 ? rule.firstDay : rule.secondDay,
      );
    case "monthly": {
      const month = start.getUTCMonth() + n;
      if (rule.monthRule === "day") return inMonth(month, rule.monthDay);
      if (rule.monthRule !== "weekday") return inMonth(month, 31);
      const lead = (rule.monthWeekday - weekdayOf(format(at(year, month, 1))) + 7) % 7;
      const day = 1 + lead + 7 * (rule.monthWeek - 1);
      return format(at(year, month, day > lastDayOf(year, month) ? day - 7 : day));
    }
  }
}

/** Whether a rule holds together. Mirrors the constraint payroll_plans_rule_complete. */
export function isCompleteRule(rule: Rule): boolean {
  const between = (value: number, low: number, high: number) =>
    Number.isInteger(value) && value >= low && value <= high;
  if (!isIsoDate(rule.startsOn) || !between(rule.cutoffDays, 0, 15)) return false;
  switch (rule.frequency) {
    case "custom":
      return rule.everyUnit === "day" ? between(rule.every, 2, 366) : between(rule.every, 1, 12);
    case "twice_monthly":
      return between(rule.firstDay, 1, 27) && between(rule.secondDay, rule.firstDay + 1, 31);
    case "monthly":
      if (rule.monthRule === "day") return between(rule.monthDay, 1, 31);
      return (
        rule.monthRule !== "weekday" ||
        (between(rule.monthWeek, 1, 5) && between(rule.monthWeekday, 1, 7))
      );
    default:
      return true;
  }
}

/** The next cycles that are paid on or after `from`, soonest first. */
export function nextCycles(
  rule: Rule,
  calendar: WorkingCalendar,
  from: string,
  count: number,
): Cycle[] {
  if (!isCompleteRule(rule) || !isIsoDate(from)) return [];
  const direction =
    rule.rolls === "before" ||
    (rule.frequency === "monthly" && rule.monthRule === "last_working_day")
      ? -1
      : rule.rolls === "after"
        ? 1
        : null;
  const cycles: Cycle[] = [];
  for (let n = 0; n < 4000 && cycles.length < count; n++) {
    const cycleDate = nominalDate(rule, n);
    if (cycleDate < rule.startsOn) continue;
    const payDate = direction ? nearestWorkingDay(cycleDate, direction, calendar) : cycleDate;
    if (payDate < from) continue;
    let cutoffDate = payDate;
    for (let back = 0; back < rule.cutoffDays; back++) {
      cutoffDate = nearestWorkingDay(addDays(cutoffDate, -1), -1, calendar);
    }
    cycles.push({ cycleDate, payDate, cutoffDate });
  }
  return cycles;
}

/** The weeks of a month, Monday first, padded with nulls so every week has seven days. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const lead = weekdayOf(format(at(year, month, 1))) - 1;
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= lastDayOf(year, month); day++) days.push(format(at(year, month, day)));
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const ordinal = (day: number) => {
  const tail =
    day % 100 > 10 && day % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][day % 10] ?? "th");
  return `${day}${tail}`;
};
const dayOfMonth = (day: number) => (day === 31 ? "last day" : ordinal(day));

/** The rule in words, to read back to the person who made it. */
export function describeRule(rule: Rule): string {
  const weekday = isIsoDate(rule.startsOn) ? WEEKDAYS[weekdayOf(rule.startsOn) - 1] : "";
  switch (rule.frequency) {
    case "weekly":
      return `Every ${weekday}`;
    case "fortnightly":
      return `Every other ${weekday}`;
    case "custom":
      if (rule.everyUnit === "day") return `Every ${rule.every} days`;
      return rule.every === 1 ? "Every month" : `Every ${rule.every} months`;
    case "twice_monthly":
      return `On the ${dayOfMonth(rule.firstDay)} and the ${dayOfMonth(rule.secondDay)}`;
    case "monthly":
      if (rule.monthRule === "day") return `On the ${dayOfMonth(rule.monthDay)} of the month`;
      if (rule.monthRule === "last_day") return "On the last day of the month";
      if (rule.monthRule === "last_working_day") return "On the last working day of the month";
      return `On the ${rule.monthWeek === 5 ? "last" : ordinal(rule.monthWeek)} ${
        WEEKDAYS[rule.monthWeekday - 1]
      } of the month`;
  }
}
