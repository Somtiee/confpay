"use client";

import { CalendarClock, CalendarX2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { CalendarLegend, type DayMark, MonthCalendar, restOn } from "./month-calendar";

export type CalendarEvent = {
  id: string;
  date: string;
  kind: DayMark["kind"] | "holiday";
  title: string;
  /** Where it stands, such as "Planned" or "Awaiting approval". */
  detail: string;
  href?: Route;
};

const dayName = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** Every pay date and preparation date of the organisation, from its runs and its schedules. */
export function PayCalendar({
  today,
  events,
  workingDays,
  holidays,
}: {
  today: string;
  events: readonly CalendarEvent[];
  workingDays: readonly number[];
  holidays: readonly string[];
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const marks = new Map<string, DayMark>();
  for (const { date, kind, title } of events) {
    if (kind === "holiday" || (kind === "prepare" && marks.has(date))) continue;
    const before = marks.get(date);
    const label = `${title}, ${kind === "payday" ? "pay date" : "run is prepared"}`;
    marks.set(date, {
      kind,
      label: before?.kind === "payday" ? `${before.label}; ${label}` : label,
    });
  }
  const shown = events
    .filter(({ date }) => date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="grid xl:grid-cols-[1.25fr_1fr]">
      <div className="min-w-0 p-5 sm:p-6">
        <MonthCalendar
          month={month}
          onMonth={setMonth}
          today={today}
          marks={marks}
          restDays={restOn({ workingDays, holidays: new Set(holidays) })}
          caption="Pay dates and preparation dates"
          footer={<CalendarLegend />}
        />
      </div>
      <div className="border-t p-5 sm:p-6 xl:border-t-0 xl:border-l">
        <h2 className="font-sans text-sm font-semibold">This month</h2>
        {shown.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing is planned in this month.</p>
        ) : (
          <ol className="mt-3 max-h-96 divide-y overflow-y-auto">
            {shown.map(({ id, date, kind, title, detail, href }) => (
              <li key={id} className="flex gap-3.5 py-3 text-sm">
                <span
                  className={cn(
                    "w-20 shrink-0 tabular-nums",
                    date < today && "text-muted-foreground",
                  )}
                >
                  {dayName.format(new Date(`${date}T00:00:00Z`))}
                </span>
                <span className="min-w-0 flex-1">
                  {href ? (
                    <Link href={href} className="font-medium underline-offset-4 hover:underline">
                      {title}
                    </Link>
                  ) : (
                    <span className="font-medium">{title}</span>
                  )}
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    {kind === "prepare" ? (
                      <CalendarClock aria-hidden className="size-3" />
                    ) : kind === "holiday" ? (
                      <CalendarX2 aria-hidden className="size-3" />
                    ) : null}
                    {detail}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
