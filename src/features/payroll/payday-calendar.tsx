"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format-date";
import { type DayMark, MonthCalendar } from "./month-calendar";

export type CalendarPayday = { date: string; name: string; label: string };

/** Someone's own paydays, a month at a time. */
export function PaydayCalendar({
  today,
  start,
  paydays,
}: {
  today: string;
  /** The day whose month is open first. */
  start: string;
  paydays: readonly CalendarPayday[];
}) {
  const [month, setMonth] = useState(start.slice(0, 7));
  const marks = new Map<string, DayMark>();
  for (const { date, name, label } of paydays) {
    const before = marks.get(date)?.label;
    const text = `${name}, ${label.toLowerCase()}`;
    marks.set(date, { kind: "payday", label: before ? `${before}; ${text}` : text });
  }
  const inMonth = paydays.filter(({ date }) => date.startsWith(month));
  return (
    <MonthCalendar
      month={month}
      onMonth={setMonth}
      today={today}
      marks={marks}
      // Which days are worked is the organisation's business, and is not in what employees get.
      restDays={() => false}
      caption="Your paydays"
      footer={
        <ul className="mt-4 space-y-1.5 border-t pt-4 text-sm">
          {inMonth.length === 0 ? (
            <li className="text-muted-foreground">No payday in this month.</li>
          ) : (
            inMonth.map(({ date, name, label }) => (
              <li key={`${date}${name}`} className="flex justify-between gap-4">
                <span className="min-w-0 truncate">
                  {formatDate(date)}, {name}
                </span>
                <span className="shrink-0 text-muted-foreground">{label}</span>
              </li>
            ))
          )}
        </ul>
      }
    />
  );
}
