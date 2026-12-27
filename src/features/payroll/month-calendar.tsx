"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { monthGrid, weekdayOf, WEEKDAYS } from "./recurrence";

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export type DayMark = {
  /** A pay date fills the day; a preparation date only outlines it. */
  kind: "payday" | "prepare";
  /** For people who cannot see the colours. */
  label: string;
};

/** A month at a time, starting on Monday. What the marks mean is said beside it. */
export function MonthCalendar({
  month,
  onMonth,
  today,
  marks,
  restDays,
  caption,
  footer,
}: {
  /** yyyy-mm */
  month: string;
  onMonth: (month: string) => void;
  today: string;
  marks: ReadonlyMap<string, DayMark>;
  /** Whether nobody works on a day. */
  restDays: (date: string) => boolean;
  caption: string;
  footer?: ReactNode;
}) {
  const [forward, setForward] = useState(true);
  const [year = 0, index = 0] = month.split("-").map(Number);
  const move = (by: number) => {
    setForward(by > 0);
    onMonth(new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7));
  };
  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between">
        <h2 aria-live="polite" className="text-heading">
          {monthName.format(new Date(Date.UTC(year, index - 1, 1)))}
        </h2>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => move(-1)}>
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
            <caption className="sr-only">{caption}</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                {WEEKDAYS.map((day) => (
                  <th key={day} scope="col" className="pb-2 font-medium">
                    <abbr title={day} className="no-underline">
                      {day.slice(0, 3)}
                    </abbr>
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
                          mark={marks.get(date)}
                          rest={restDays(date)}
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
      {footer}
    </div>
  );
}

function Day({
  date,
  today,
  mark,
  rest,
}: {
  date: string;
  today: boolean;
  mark: DayMark | undefined;
  rest: boolean;
}) {
  const payday = mark?.kind === "payday";
  return (
    <span
      title={mark?.label}
      className={cn(
        "relative mx-auto flex aspect-square max-h-12 w-full items-center justify-center rounded-sm",
        rest && "text-muted-foreground",
        today && "ring-1 ring-input ring-inset",
      )}
    >
      {mark ? (
        <motion.span
          aria-hidden
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={glide}
          className={cn(
            "absolute inset-0 rounded-sm",
            payday ? "bg-accent shadow-accent" : "border border-dashed border-accent",
          )}
        />
      ) : null}
      <span className={cn("relative", payday && "font-semibold text-accent-foreground")}>
        {Number(date.slice(8))}
      </span>
      {mark ? <span className="sr-only">, {mark.label}</span> : null}
      {today ? <span className="sr-only">, today</span> : null}
    </span>
  );
}

export const CalendarLegend = () => (
  <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
    <li className="flex items-center gap-2">
      <span aria-hidden className="size-3 rounded-xs bg-accent" /> Pay date
    </li>
    <li className="flex items-center gap-2">
      <span aria-hidden className="size-3 rounded-xs border border-dashed border-accent" /> Run is
      prepared
    </li>
  </ul>
);

/** Whether nobody works on a day, as a function of the organisation's calendar. */
export const restOn =
  ({ workingDays, holidays }: { workingDays: readonly number[]; holidays: ReadonlySet<string> }) =>
  (date: string) =>
    !workingDays.includes(weekdayOf(date)) || holidays.has(date);
