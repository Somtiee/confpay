import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { readAllocation } from "./allocation";
import { FREQUENCIES, isCompleteRule, isIsoDate } from "./recurrence";
import { RUN_KINDS } from "./runs";

/** Mirrors the limit in save_payroll_plan() and save_payroll_run(). */
export const MAX_PEOPLE = 200;

const isoDate = z.string().refine(isIsoDate, "Choose a date");
const whole = z.number().int();

export const ruleSchema = z
  .object({
    frequency: z.enum(FREQUENCIES.map(({ value }) => value)),
    startsOn: isoDate,
    every: whole,
    everyUnit: z.enum(["day", "month"]),
    firstDay: whole,
    secondDay: whole,
    monthRule: z.enum(["day", "last_day", "last_working_day", "weekday"]),
    monthDay: whole,
    monthWeek: whole,
    monthWeekday: whole,
    rolls: z.enum(["before", "after", "none"]),
    cutoffDays: whole,
  })
  .refine(isCompleteRule, "These dates do not make a schedule yet");

const amount = z.string().max(40);
/** A plan holds regular pay only. An empty amount is one that nobody has decided yet. */
const planMember = z
  .object({ workerId: z.uuid(), base: amount })
  .refine(
    ({ base }) =>
      base.trim() === "" ||
      readAllocation({ base, bonus: "", adjustment: "", note: "" }, payrollToken.decimals).ok,
    "One of these amounts cannot be paid",
  );

export const planSchema = z.object({
  name: z.string().trim().min(1, "Give the plan a name").max(80, "Use at most 80 characters"),
  ownerId: z.uuid("Choose who looks after it"),
  rule: ruleSchema,
  approvals: whole.min(1).max(5),
  separateApprover: z.boolean(),
  members: z.array(planMember).max(MAX_PEOPLE, `A plan holds at most ${MAX_PEOPLE} people`),
});
export type PlanInput = z.infer<typeof planSchema>;

export const newRunSchema = z.object({
  /** Made up by the browser, so that a second click does not make a second run. */
  key: z.uuid(),
  kind: z.enum(RUN_KINDS.map(({ value }) => value).filter((kind) => kind !== "regular")),
  name: z.string().trim().min(1, "Say what it is for").max(120, "Use at most 120 characters"),
  payDate: isoDate,
  correctsId: z.uuid().optional(),
});
export type NewRunInput = z.infer<typeof newRunSchema>;

export const runSchema = z.object({
  name: z.string().trim().min(1, "Give the run a name").max(120, "Use at most 120 characters"),
  payDate: isoDate,
  lines: z
    .array(
      z.object({
        workerId: z.uuid(),
        base: amount,
        bonus: amount,
        adjustment: amount,
        note: z.string().trim().max(200, "Keep reasons under 200 characters"),
        excluded: z.string().trim().max(200, "Keep reasons under 200 characters").nullable(),
        imported: z.boolean(),
      }),
    )
    .max(MAX_PEOPLE, `A run holds at most ${MAX_PEOPLE} people`),
  /** The file amounts came from, since the last time this was saved. */
  source: z
    .object({
      fileName: z.string().trim().min(1).max(200),
      fileHash: z.string().regex(/^[0-9a-f]{64}$/),
      rowsRead: whole.min(1).max(5000),
      rowsUsed: whole.min(0).max(5000),
    })
    .optional(),
});
export type RunInput = z.infer<typeof runSchema>;

const zones = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);
export const TIME_ZONES = [...zones].sort();

export const calendarSchema = z.object({
  timeZone: z.string().refine((zone) => zones.has(zone), "Choose a time zone"),
  workingDays: z.array(whole.min(1).max(7)).min(1, "Choose at least one working day").max(7),
  holidays: z
    .array(
      z.object({
        day: isoDate,
        name: z.string().trim().min(1, "Name this day").max(80, "Use at most 80 characters"),
      }),
    )
    .max(200, "Keep at most 200 days")
    .refine(
      (days) => new Set(days.map(({ day }) => day)).size === days.length,
      "The same day is in this list twice",
    ),
});
export type CalendarInput = z.infer<typeof calendarSchema>;
