import "server-only";
import { z } from "zod";
import type { RunTag } from "@/features/copilot/cards";
import { personHref, runHref, scheduleHref, type StaffRecord } from "@/features/copilot/findings";
import { payrollToken } from "@/blockchain/network";
import type { Plan, RunSummary } from "@/features/payroll/queries";
import { isEditable, kindLabel, runDisplay } from "@/features/payroll/runs";
import { type ToolContext, ToolProblem } from "../tool";

export const TOKEN = { symbol: payrollToken.symbol, decimals: payrollToken.decimals };
export const SHOWN = 40;

export const reference = (kind: "person" | "run" | "schedule") =>
  z.string().max(40).describe(`A reference like ${kind}-0123456789, from another tool`);

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const people = (n: number) => count(n, "person", "people");
export const are = (n: number) => (n === 1 ? "is" : "are");

const plain = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");
export const contains = (text: string | null, part: string) =>
  text !== null && plain(text).includes(plain(part));

export const giveRun = ({ references }: ToolContext, run: { id: string; name: string }) =>
  references.give("run", { id: run.id, name: run.name, href: runHref(run.id) });
export const giveSchedule = ({ references }: ToolContext, plan: { id: string; name: string }) =>
  references.give("schedule", { id: plan.id, name: plan.name, href: scheduleHref(plan.id) });
export const givePerson = ({ references }: ToolContext, person: { id: string; name: string }) =>
  references.give("person", { id: person.id, name: person.name, href: personHref(person.id) });

/** The run a reference stands for, among those this person can read. */
export async function findRun(context: ToolContext, code: string) {
  const found = context.references.find("run", code, await context.records.runs());
  const run = found && (await context.records.run(found.id));
  if (!run) throw new ToolProblem("There is no pay run with that reference.");
  return run;
}

export async function findSchedule(context: ToolContext, code: string): Promise<Plan> {
  const plan = context.references.find("schedule", code, await context.records.schedules());
  if (!plan) throw new ToolProblem("There is no schedule with that reference.");
  return plan;
}

export async function findPeople(context: ToolContext, codes: readonly string[]) {
  const staff = await context.records.staff();
  return codes.map((code) => {
    const person = context.references.find("person", code, staff);
    if (!person) throw new ToolProblem("There is nobody with one of those references.");
    return person;
  });
}

export const toTag = (run: RunSummary): RunTag => ({
  id: run.id,
  name: run.name,
  kind: kindLabel(run.kind),
  status: run.status,
  submittedAt: run.submittedAt,
  payDate: run.payDate,
  people: run.people,
});

/** A run for a model: what it is and where it stands. */
export const aboutRun = (context: ToolContext, run: RunSummary) => ({
  run: giveRun(context, run),
  kind: run.kind,
  state: runDisplay(run).label,
  pay_date: run.payDate,
  people: run.people,
  can_be_edited: isEditable(run),
});

export const personRow = (person: StaffRecord, note?: string) => ({
  id: person.id,
  name: person.name,
  detail: person.detail,
  state: person.payState,
  note,
  href: personHref(person.id),
});
