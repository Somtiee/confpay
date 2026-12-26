import type { PAY_FREQUENCIES } from "@/features/organisation/schema";

/** How often people are paid. "custom" repeats every so many days. */
export type Cadence = (typeof PAY_FREQUENCIES)[number]["value"] | "custom";

export type PaySchedule = {
  cadence: Cadence;
  /** The first pay date, as yyyy-mm-dd. Twice a month ignores its day: 15th and last. */
  first: string;
  /** For "custom" only. */
  everyDays: number;
  /** Pay on the Friday before when a date falls on a weekend. */
  avoidWeekends: boolean;
};

const DAY = 86_400_000;
const parse = (date: string) => new Date(`${date}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);
const lastDayOf = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

export const isIsoDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(parse(value).getTime()) &&
  format(parse(value)) === value;

function beforeWeekend(date: Date) {
  const day = date.getUTCDay();
  const back = day === 6 ? 1 : day === 0 ? 2 : 0;
  return new Date(date.getTime() - back * DAY);
}

/**
 * The next pay dates of a schedule, soonest first. Works on calendar dates in UTC, so it gives the
 * same answer everywhere. A date that does not exist in a month moves to its last day, and the
 * month after goes back to the chosen one.
 */
export function payDates(
  { cadence, first, everyDays, avoidWeekends }: PaySchedule,
  count: number,
): string[] {
  if (!isIsoDate(first)) return [];
  const start = parse(first);
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth();
  const dates: Date[] = [];

  if (cadence === "monthly") {
    for (let index = 0; index < count; index++) {
      const last = lastDayOf(year, month + index);
      dates.push(new Date(Date.UTC(year, month + index, Math.min(start.getUTCDate(), last))));
    }
  } else if (cadence === "twice_monthly") {
    for (let index = 0; dates.length < count; index++) {
      for (const day of [15, lastDayOf(year, month + index)]) {
        const date = new Date(Date.UTC(year, month + index, day));
        if (date >= start && dates.length < count) dates.push(date);
      }
    }
  } else {
    const step = cadence === "weekly" ? 7 : cadence === "fortnightly" ? 14 : everyDays;
    if (!Number.isInteger(step) || step < 1) return [];
    for (let index = 0; index < count; index++) {
      dates.push(new Date(start.getTime() + index * step * DAY));
    }
  }
  return dates.map((date) => format(avoidWeekends ? beforeWeekend(date) : date));
}

/** A sensible first pay date to start from: the next Friday, or the end of the month. */
export function suggestFirstDate(today: string, cadence: Cadence): string {
  const date = parse(today);
  if (cadence === "monthly" || cadence === "twice_monthly") {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    return format(new Date(Date.UTC(year, month, lastDayOf(year, month))));
  }
  return format(new Date(date.getTime() + ((5 - date.getUTCDay() + 7) % 7) * DAY));
}

/** The weeks of a month, Monday first, padded with nulls so every week has seven days. */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const days: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= lastDayOf(year, month); day++) {
    days.push(format(new Date(Date.UTC(year, month, day))));
  }
  while (days.length % 7 !== 0) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}
