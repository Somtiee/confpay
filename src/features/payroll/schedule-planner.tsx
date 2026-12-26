"use client";

import { CalendarCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { cn } from "@/lib/utils";
import { type Cadence, isIsoDate, monthGrid, type PaySchedule, payDates } from "./schedule";

const CADENCES: readonly { value: Cadence; label: string; summary: string }[] = [
  ...PAY_FREQUENCIES.map(({ value, label }) => ({
    value,
    label,
    summary: {
      weekly: "Every 7 days",
      fortnightly: "Every 14 days",
      twice_monthly: "15th and last day",
      monthly: "Same day each month",
    }[value],
  })),
  { value: "custom", label: "Custom", summary: "Every so many days" },
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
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

/**
 * Works out when people would be paid, on a calendar and as a list. It only plans: nothing is
 * saved, and no pay run is created from it.
 */
export function SchedulePlanner({
  today,
  initial,
}: {
  /** yyyy-mm-dd, from the server, so both sides agree on it. */
  today: string;
  initial: PaySchedule;
}) {
  const [schedule, setSchedule] = useState(initial);
  const [month, setMonth] = useState(() => monthOf(initial.first));
  const [forward, setForward] = useState(true);
  const change = (changes: Partial<PaySchedule>) => setSchedule({ ...schedule, ...changes });

  const dates = payDates(schedule, 60);
  const marked = new Set(dates);
  const next = dates.filter((date) => date >= today).slice(0, 5);
  const [year = 0, index = 0] = month.split("-").map(Number);
  const move = (by: number) => {
    setForward(by > 0);
    setMonth(new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7));
  };

  return (
    <div className="grid lg:grid-cols-[20rem_1fr]">
      <div className="space-y-6 border-b p-5 sm:p-6 lg:border-r lg:border-b-0">
        <ChoiceGroup
          legend="How often"
          name="cadence"
          options={CADENCES}
          selected={schedule.cadence}
          onChange={(event) => change({ cadence: event.target.value as Cadence })}
          className="grid-cols-2 lg:grid-cols-1"
        />
        <AnimatePresence initial={false}>
          {schedule.cadence === "custom" ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={settle}
              className="-mx-1.5 overflow-hidden px-1.5"
            >
              <Field
                label="Days between pay dates"
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                value={Number.isNaN(schedule.everyDays) ? "" : schedule.everyDays}
                onChange={(event) => change({ everyDays: event.target.valueAsNumber })}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
        <Field
          label={schedule.cadence === "twice_monthly" ? "Starting from" : "First pay date"}
          type="date"
          value={schedule.first}
          onChange={(event) => {
            const first = event.target.value;
            change({ first });
            if (isIsoDate(first)) {
              setForward(first.slice(0, 7) >= month);
              setMonth(monthOf(first));
            }
          }}
        />
        <Switch
          label="Avoid weekends"
          hint="Pay on the Friday before"
          checked={schedule.avoidWeekends}
          onCheckedChange={(avoidWeekends) => change({ avoidWeekends })}
        />
      </div>

      <div className="grid min-w-0 xl:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 aria-live="polite" className="text-heading">
              {monthName.format(new Date(Date.UTC(year, index - 1, 1)))}
            </h2>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous month"
                onClick={() => move(-1)}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => move(1)}>
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
          <div className="overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false} custom={forward}>
              <motion.table
                key={month}
                custom={forward}
                variants={{
                  enter: (ahead: boolean) => ({ x: ahead ? 36 : -36, opacity: 0 }),
                  rest: { x: 0, opacity: 1 },
                  leave: (ahead: boolean) => ({ x: ahead ? -36 : 36, opacity: 0 }),
                }}
                initial="enter"
                animate="rest"
                exit="leave"
                transition={{ ...settle, duration: 0.35 }}
                className="w-full table-fixed text-center text-sm tabular-nums"
              >
                <caption className="sr-only">Pay dates this month</caption>
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    {WEEKDAYS.map((day) => (
                      <th key={day} scope="col" className="pb-2 font-medium">
                        {day}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {monthGrid(year, index - 1).map((week, row) => (
                    <tr key={row}>
                      {week.map((date, column) => (
                        <td key={column} className="p-0.5">
                          {date ? (
                            <Day
                              date={date}
                              today={date === today}
                              payday={marked.has(date)}
                              weekend={column > 4}
                            />
                          ) : null}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </motion.table>
            </AnimatePresence>
          </div>
        </div>

        <div className="border-t p-5 sm:p-6 xl:border-t-0 xl:border-l">
          <h2 className="font-sans text-sm font-semibold">Next pay dates</h2>
          {next.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Choose a first pay date to see what follows.
            </p>
          ) : (
            <ol className="mt-4">
              <AnimatePresence initial={false} mode="popLayout">
                {next.map((date, position) => {
                  const away = daysBetween(today, date);
                  return (
                    <motion.li
                      key={date}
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
                        <span className="block font-medium">{fullDate(date)}</span>
                        <span className="block text-xs text-muted-foreground">
                          {away === 0 ? "Today" : away === 1 ? "Tomorrow" : `In ${away} days`}
                        </span>
                      </span>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}

const monthOf = (date: string) => date.slice(0, 7);

function Day({
  date,
  today,
  payday,
  weekend,
}: {
  date: string;
  today: boolean;
  payday: boolean;
  weekend: boolean;
}) {
  return (
    <span
      className={cn(
        "relative mx-auto flex aspect-square max-h-12 w-full items-center justify-center rounded-sm",
        weekend && "text-muted-foreground",
        today && "ring-1 ring-input ring-inset",
      )}
    >
      {payday ? (
        <motion.span
          aria-hidden
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={glide}
          className="absolute inset-0 rounded-sm bg-accent shadow-accent"
        />
      ) : null}
      <span className={cn("relative", payday && "font-semibold text-accent-foreground")}>
        {Number(date.slice(8))}
      </span>
      {payday ? <span className="sr-only">, pay date</span> : null}
      {today ? <span className="sr-only">, today</span> : null}
    </span>
  );
}
