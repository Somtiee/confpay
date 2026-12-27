"use client";

import { CalendarPlus, Trash2 } from "lucide-react";
import { type FormEvent, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { PagedList } from "@/components/ui/paged-list";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { cn } from "@/lib/utils";
import { saveCalendar } from "./actions";
import type { PayCalendar } from "./queries";
import { isIsoDate, WEEKDAYS } from "./recurrence";

/** The days an organisation works, which decide where pay dates move to. */
export function CalendarForm({
  organisationId,
  calendar,
  timeZones,
}: {
  organisationId: string;
  calendar: PayCalendar;
  timeZones: string[];
}) {
  const toast = useToast();
  const [timeZone, setTimeZone] = useState(calendar.timeZone);
  const [workingDays, setWorkingDays] = useState<number[]>(calendar.workingDays);
  const [holidays, setHolidays] = useState(calendar.holidays);
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  const add = () => {
    if (!isIsoDate(day) || name.trim() === "") return setProblem("Give the day a date and a name.");
    if (holidays.some((holiday) => holiday.day === day)) {
      return setProblem("That day is in the list already.");
    }
    setProblem(null);
    setHolidays(
      [...holidays, { day, name: name.trim() }].sort((a, b) => a.day.localeCompare(b.day)),
    );
    setDay("");
    setName("");
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await submitAction(
        saveCalendar(organisationId, { timeZone, workingDays, holidays }),
      );
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) toast({ tone: "success", title: "Pay calendar saved" });
    });
  };

  return (
    <form onSubmit={save}>
      <Card className="divide-y">
        <div className="space-y-6 p-5 sm:p-7">
          {problem ? (
            <Alert role="alert" variant="danger">
              {problem}
            </Alert>
          ) : null}
          <NativeSelect
            label="Time zone"
            placeholder="Choose a time zone"
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
            options={timeZones.map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))}
          />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Working days</legend>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {WEEKDAYS.map((label, index) => {
                const value = index + 1;
                const checked = workingDays.includes(value);
                return (
                  <label
                    key={label}
                    className={cn(
                      "flex h-11 cursor-pointer items-center justify-center rounded-md border border-input/50 text-sm transition-colors hover:border-input has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                      checked && "border-accent bg-accent-soft font-medium",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      aria-label={label}
                      checked={checked}
                      onChange={() =>
                        setWorkingDays(
                          checked
                            ? workingDays.filter((other) => other !== value)
                            : [...workingDays, value].sort(),
                        )
                      }
                    />
                    <span aria-hidden>{label.slice(0, 3)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <div>
            <h2 className="font-sans text-sm font-semibold">Days off</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Public holidays and days you are closed. Pay dates move around them, as each schedule
              says. CONFPAY does not know your country&apos;s holidays, so add them here.
            </p>
          </div>
          <div className="grid items-end gap-3 sm:grid-cols-[11rem_1fr_auto]">
            <Field
              label="Date"
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
            <Field
              label="Name"
              placeholder="Such as New Year's Day"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button variant="outline" className="h-11" onClick={add}>
              <CalendarPlus aria-hidden /> Add day
            </Button>
          </div>
          {holidays.length > 0 ? (
            <PagedList size={8} className="divide-y rounded-md border">
              {holidays.map((holiday) => (
                <li
                  key={holiday.day}
                  className="flex items-center justify-between gap-3 py-1.5 pr-1.5 pl-4 text-sm"
                >
                  <span>
                    <span className="font-medium">{holiday.name}</span>{" "}
                    <span className="text-muted-foreground">{formatDate(holiday.day)}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${holiday.name}`}
                    onClick={() => setHolidays(holidays.filter((other) => other !== holiday))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </PagedList>
          ) : (
            <p className="text-sm text-muted-foreground">No days off yet.</p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-7">
          <p className="text-sm text-muted-foreground">
            Changes count for runs that are not prepared yet.
          </p>
          <Button type="submit" variant="accent" disabled={busy}>
            {busy ? "Saving…" : "Save calendar"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
