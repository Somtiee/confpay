"use client";

import { CalendarCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CalendarLegend, type DayMark, MonthCalendar, restOn } from "./month-calendar";
import {
  addDays,
  describeRule,
  FREQUENCIES,
  type Frequency,
  isIsoDate,
  nextCycles,
  type Rule,
  weekdayOf,
  WEEKDAYS,
  type WorkingCalendar,
} from "./recurrence";

const SUMMARIES: Record<Frequency, string> = {
  weekly: "The same weekday",
  fortnightly: "Every 14 days",
  twice_monthly: "Two dates you choose",
  monthly: "A date, the last day or a weekday",
  custom: "Every so many days or months",
};
const longDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const fullDate = (iso: string) => longDate.format(new Date(`${iso}T00:00:00Z`));
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const monthOf = (date: string) => date.slice(0, 7);
const numbers = (from: number, to: number, label: (value: number) => string) =>
  Array.from({ length: to - from + 1 }, (_, index) => ({
    value: String(from + index),
    label: label(from + index),
  }));
const dayLabel = (day: number) => (day === 31 ? "Last day" : `Day ${day}`);

/**
 * Builds a schedule and shows, as it changes, when people would be paid and when each run would be
 * prepared. The same sums run in the database, which prepares the runs.
 */
export function SchedulePlanner({
  today,
  calendar,
  timeZone,
  rule,
  onChange,
}: {
  /** yyyy-mm-dd where the organisation is, from the server, so both sides agree on it. */
  today: string;
  calendar: WorkingCalendar;
  /** Where midnight is counted. */
  timeZone: string;
  rule: Rule;
  onChange: (rule: Rule) => void;
}) {
  const [month, setMonth] = useState(() => monthOf(rule.startsOn));
  const change = (changes: Partial<Rule>) => {
    const next = { ...rule, ...changes };
    onChange(next);
    const first = nextCycles(next, calendar, today, 1)[0];
    if (first) setMonth(monthOf(first.payDate));
  };

  const cycles = nextCycles(rule, calendar, addDays(today, -40), 60);
  const marks = new Map<string, DayMark>();
  for (const { cutoffDate } of cycles) {
    marks.set(cutoffDate, { kind: "prepare", label: "run is prepared" });
  }
  for (const { payDate } of cycles) marks.set(payDate, { kind: "payday", label: "pay date" });
  const next = cycles.filter(({ payDate }) => payDate >= today).slice(0, 5);

  return (
    <div className="grid lg:grid-cols-[21rem_1fr]">
      <div className="space-y-6 border-b p-5 sm:p-6 lg:border-r lg:border-b-0">
        <ChoiceGroup
          legend="How often"
          name="frequency"
          options={FREQUENCIES.map((option) => ({ ...option, summary: SUMMARIES[option.value] }))}
          selected={rule.frequency}
          onChange={(event) => change({ frequency: event.target.value as Frequency })}
          className="grid-cols-2 lg:grid-cols-1"
        />
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div
            key={rule.frequency}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={settle}
            className="space-y-4"
          >
            <RuleFields rule={rule} onChange={change} />
          </motion.div>
        </AnimatePresence>
        <Select
          label="When that is not a working day"
          value={rule.rolls}
          onValueChange={(rolls) => change({ rolls: rolls as Rule["rolls"] })}
          options={[
            { value: "before", label: "Pay on the working day before" },
            { value: "after", label: "Pay on the working day after" },
            { value: "none", label: "Keep the date" },
          ]}
        />
        <Select
          label="Prepare the run"
          value={String(rule.cutoffDays)}
          onValueChange={(days) => change({ cutoffDays: Number(days) })}
          options={numbers(0, 15, (days) =>
            days === 0
              ? "On the pay date itself"
              : `${days} working ${days === 1 ? "day" : "days"} before`,
          )}
        />
      </div>

      <div className="grid min-w-0 xl:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 p-5 sm:p-6">
          <MonthCalendar
            month={month}
            onMonth={setMonth}
            today={today}
            marks={marks}
            restDays={restOn(calendar)}
            caption="Pay dates this month"
            footer={<CalendarLegend />}
          />
        </div>
        <div className="border-t p-5 sm:p-6 xl:border-t-0 xl:border-l">
          <h2 className="font-sans text-sm font-semibold">
            {next.length === 0 ? "Next pay dates" : describeRule(rule)}
          </h2>
          {next.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Complete the schedule to see its pay dates.
            </p>
          ) : (
            <ol className="mt-4">
              <AnimatePresence initial={false} mode="popLayout">
                {next.map(({ payDate, cutoffDate }, position) => {
                  const away = daysBetween(today, payDate);
                  return (
                    <motion.li
                      key={payDate}
                      layout
                      initial={{ opacity: 0, x: 14 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, transition: { duration: 0.1 } }}
                      transition={{ ...glide, delay: position * 0.03 }}
                      className="relative flex gap-4 pb-5 last:pb-0"
                    >
                      {position < next.length - 1 ? (
                        <span
                          aria-hidden
                          className="absolute top-7 bottom-1 left-3 w-px bg-border"
                        />
                      ) : null}
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-surface",
                          position === 0 && "border-accent bg-accent text-accent-foreground",
                        )}
                      >
                        <CalendarCheck className="size-3" />
                      </span>
                      <span className="text-sm">
                        <span className="block font-medium">{fullDate(payDate)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {away === 0 ? "Today" : away === 1 ? "Tomorrow" : `In ${away} days`}
                          {cutoffDate === payDate
                            ? ", prepared at 00:00"
                            : `, prepared ${fullDate(cutoffDate)}, 00:00`}
                        </span>
                      </span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ol>
          )}
          {next.length > 0 ? (
            <p className="mt-5 border-t pt-4 text-xs text-muted-foreground">
              Runs are prepared as the day begins, {timeZone.replaceAll("_", " ")} time. People are
              paid when you approve and sign, so a pay date has no time of its own.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function RuleFields({
  rule,
  onChange,
}: {
  rule: Rule;
  onChange: (changes: Partial<Rule>) => void;
}) {
  const start = (label: string, hint?: string) => (
    <Field
      label={label}
      type="date"
      value={rule.startsOn}
      {...(hint ? { hint } : {})}
      onChange={(event) => onChange({ startsOn: event.target.value })}
    />
  );
  const weekday = isIsoDate(rule.startsOn) ? WEEKDAYS[weekdayOf(rule.startsOn) - 1] : null;
  switch (rule.frequency) {
    case "weekly":
    case "fortnightly":
      return (
        <>
          <Select
            label="Weekday"
            value={String(isIsoDate(rule.startsOn) ? weekdayOf(rule.startsOn) : 5)}
            onValueChange={(day) => {
              if (!isIsoDate(rule.startsOn)) return;
              // The first such day on or after the date that was there.
              const ahead = (Number(day) - weekdayOf(rule.startsOn) + 7) % 7;
              onChange({ startsOn: addDays(rule.startsOn, ahead) });
            }}
            options={WEEKDAYS.map((label, index) => ({ value: String(index + 1), label }))}
          />
          {start("First pay date", weekday ? `A ${weekday}` : undefined)}
        </>
      );
    case "twice_monthly":
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="First date"
              value={String(rule.firstDay)}
              onValueChange={(value) => {
                const firstDay = Number(value);
                onChange({ firstDay, secondDay: Math.max(rule.secondDay, firstDay + 1) });
              }}
              options={numbers(1, 27, dayLabel)}
            />
            <Select
              label="Second date"
              value={String(rule.secondDay)}
              onValueChange={(value) => onChange({ secondDay: Number(value) })}
              options={numbers(rule.firstDay + 1, 31, dayLabel)}
            />
          </div>
          {start("Starting from", "A date a short month does not have becomes its last day.")}
        </>
      );
    case "monthly":
      return (
        <>
          <Select
            label="On"
            value={rule.monthRule}
            onValueChange={(value) => onChange({ monthRule: value as Rule["monthRule"] })}
            options={[
              { value: "last_working_day", label: "The last working day" },
              { value: "last_day", label: "The last calendar day" },
              { value: "day", label: "A day of the month" },
              { value: "weekday", label: "A weekday of the month" },
            ]}
          />
          {rule.monthRule === "day" ? (
            <Select
              label="Day of the month"
              value={String(rule.monthDay)}
              onValueChange={(value) => onChange({ monthDay: Number(value) })}
              options={numbers(1, 31, (day) => `Day ${day}`)}
            />
          ) : null}
          {rule.monthRule === "weekday" ? (
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Which one"
                value={String(rule.monthWeek)}
                onValueChange={(value) => onChange({ monthWeek: Number(value) })}
                options={["First", "Second", "Third", "Fourth", "Last"].map((label, index) => ({
                  value: String(index + 1),
                  label,
                }))}
              />
              <Select
                label="Weekday"
                value={String(rule.monthWeekday)}
                onValueChange={(value) => onChange({ monthWeekday: Number(value) })}
                options={WEEKDAYS.map((label, index) => ({ value: String(index + 1), label }))}
              />
            </div>
          ) : null}
          {start(
            "Starting from",
            rule.monthRule === "day" && rule.monthDay > 28
              ? "Months without that day are paid on their last day."
              : undefined,
          )}
        </>
      );
    case "custom":
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Every"
              type="number"
              inputMode="numeric"
              min={rule.everyUnit === "day" ? 2 : 1}
              max={rule.everyUnit === "day" ? 366 : 12}
              value={Number.isNaN(rule.every) ? "" : rule.every}
              onChange={(event) => onChange({ every: event.target.valueAsNumber })}
            />
            <Select
              label="Unit"
              value={rule.everyUnit}
              onValueChange={(unit) => onChange({ everyUnit: unit as Rule["everyUnit"] })}
              options={[
                { value: "day", label: "Days" },
                { value: "month", label: "Months" },
              ]}
            />
          </div>
          {start("First pay date", weekday ? `A ${weekday}` : undefined)}
        </>
      );
  }
}
