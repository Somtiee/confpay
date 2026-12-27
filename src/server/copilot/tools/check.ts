import "server-only";
import type { Route } from "next";
import { isAddress } from "viem";
import { z } from "zod";
import type { Card, Finding } from "@/features/copilot/cards";
import {
  blockerOf,
  duplicates,
  fromRow,
  missingDetails,
  personHref,
  scheduleProblems,
  sortFindings,
  type StaffRecord,
  tally,
} from "@/features/copilot/findings";
import { flagsOf, toLines } from "@/features/payroll/lines";
import { checkRows, mappingProblem, readFile, toRows } from "@/features/payroll/import";
import { readAllocation, reviewRun } from "@/features/payroll/allocation";
import { isEditable, runDisplay } from "@/features/payroll/runs";
import { readPeople, reviewPeople } from "@/features/workforce/import";
import { FIELD_LABELS } from "@/features/workforce/fields";
import type { PayRun } from "@/features/payroll/queries";
import { changeRows, cycleAhead, cycleName, inspect, money, type Previous } from "../draft";
import { defineTool, type ToolContext, ToolProblem, type ToolResult } from "../tool";
import {
  count,
  findPeople,
  findRun,
  findSchedule,
  givePerson,
  giveRun,
  people,
  personRow,
  reference,
  SHOWN,
  TOKEN,
} from "./shared";

const findingsCard = (title: string, checked: string, findings: readonly Finding[]): Card => ({
  kind: "findings",
  title,
  checked,
  findings: findings.slice(0, SHOWN),
  more: Math.max(findings.length - SHOWN, 0),
});

const split = (findings: readonly Finding[]) => {
  const errors = findings.filter(({ level }) => level === "error").length;
  return { errors, looks: findings.length - errors };
};
/** "2 problems to fix, 1 thing to look at", which are not the same. */
export function foundInWords(findings: readonly Finding[]) {
  const { errors, looks } = split(findings);
  if (findings.length === 0) return "Nothing was found.";
  return `${[
    errors > 0 && `${count(errors, "confirmed problem")}`,
    looks > 0 &&
      `${count(looks, "thing")} worth a look, which may be right as ${looks === 1 ? "it is" : "they are"}`,
  ]
    .filter(Boolean)
    .join(" and ")}.`;
}
const forModel = (findings: readonly Finding[]) => ({
  confirmed_problems: split(findings).errors,
  unusual_things_that_may_be_right: split(findings).looks,
  findings: tally(findings),
});
const counted = (findings: readonly Finding[]) => {
  const { errors, looks } = split(findings);
  return { problems: errors, unusual: looks };
};

/** What the payroll checks say about a stored run. */
export async function inspectRun(context: ToolContext, run: PayRun) {
  const lines = toLines(run);
  const { findings } = await inspect(context, {
    kind: run.kind,
    payDate: run.payDate,
    lines,
    previous: run.previous,
  });
  // The database knows which amounts are older than the agreed pay they came from.
  const changed = reviewRun(lines, { decimals: TOKEN.decimals, flags: flagsOf(run) }).issues.filter(
    ({ code }) => code === "pay_changed",
  );
  return sortFindings([
    ...findings,
    ...changed.map((issue): Finding => ({
      code: issue.code,
      level: "look",
      who: issue.name,
      href: personHref(issue.workerId),
      what: "Has had a change of agreed pay since this amount was set",
      why: "The amount here may be from before the change.",
      fix: "Compare it with their agreed pay, and enter it again if it is out of date.",
    })),
  ]);
}

const incomplete = (staff: readonly StaffRecord[]): Finding[] =>
  staff.flatMap((person) => {
    const missing = missingDetails(person);
    return missing.length === 0
      ? []
      : [
          {
            code: "incomplete_record",
            level: "look" as const,
            who: person.name,
            href: personHref(person.id),
            what: `Has no ${missing.join(", ")} on record`,
            why: "Reports, imports and suggested amounts work better with a complete record.",
            fix: "Open their record and fill it in.",
          },
        ];
  });

export const validatePayrollRecords = defineTool({
  name: "validate_payroll_records",
  label: "Checking the records",
  description:
    "Runs CONFPAY's own payroll checks. Give a pay run or a schedule to check what is in it. Without either it checks the workforce: who cannot be paid and why, possible duplicates, people in no schedule or in two, and incomplete records. A confirmed problem is a fact; something unusual may be perfectly right.",
  input: z.object({
    run: reference("run").optional(),
    schedule: reference("schedule").optional(),
    about: z
      .enum(["everything", "cannot_be_paid", "duplicates", "schedules", "incomplete"])
      .default("everything")
      .describe("For the workforce: what to look for"),
  }),
  async run({ run: runCode, schedule, about }, context): Promise<ToolResult> {
    const { records } = context;
    if (runCode) {
      const run = await findRun(context, runCode);
      if (!isEditable(run)) {
        return {
          data: { run: runCode, state: runDisplay(run).label, checked: false },
          summary: `${run.name} is no longer being prepared, so there is nothing left to correct in it.`,
        };
      }
      const findings = await inspectRun(context, run);
      return {
        data: {
          run: giveRun(context, run),
          checked: people(run.items.length),
          ...forModel(findings),
        },
        summary: `${run.name}: ${foundInWords(findings)}`,
        cards: [findingsCard(run.name, people(run.items.length), findings)],
        about: counted(findings),
      };
    }
    if (schedule) {
      const plan = await findSchedule(context, schedule);
      const cycle = await cycleAhead(records, plan);
      if (!cycle) throw new ToolProblem("That schedule is paused, so it has no next pay date.");
      const { findings } = await inspect(context, { kind: "regular", ...cycle });
      const checked = people(cycle.lines.length);
      return {
        data: { schedule, checked, next_pay_date: cycle.payDate, ...forModel(findings) },
        summary: `${plan.name}: ${foundInWords(findings)}`,
        cards: [findingsCard(cycleName(plan, cycle.payDate), checked, findings)],
        about: counted(findings),
      };
    }
    const [staff, plans] = await Promise.all([records.staff(), records.schedules()]);
    const wants = (part: typeof about) => about === "everything" || about === part;
    const findings = sortFindings([
      ...(wants("cannot_be_paid") ? staff.flatMap((person) => blockerOf(person) ?? []) : []),
      ...(wants("duplicates") ? duplicates(staff) : []),
      ...(wants("schedules") ? scheduleProblems(staff, plans) : []),
      ...(wants("incomplete") ? incomplete(staff) : []),
    ]);
    return {
      data: { checked: people(staff.length), ...forModel(findings) },
      summary: `Checked ${people(staff.length)}. ${foundInWords(findings)}`,
      cards: [findingsCard("Workforce records", people(staff.length), findings)],
      about: { people: staff.length, ...counted(findings) },
    };
  },
});

const isTeam = ({ classification }: StaffRecord, kind: string | undefined) =>
  !kind || classification === kind;

export const checkRecipientEligibility = defineTool({
  name: "check_recipient_eligibility",
  label: "Checking who can be paid",
  description:
    "Whether people could be paid today and, if not, what stands in the way. For some people by reference, for everyone of a kind, or for the whole workforce.",
  input: z.object({
    people: z.array(reference("person")).max(50).optional(),
    kind: z
      .enum(["employee", "contractor"])
      .optional()
      .describe("Leave out for everyone, which is one check and not two"),
  }),
  async run({ people: codes, kind }, context) {
    const chosen = codes?.length
      ? await findPeople(context, codes)
      : (await context.records.staff()).filter((person) => isTeam(person, kind));
    const findings = chosen.flatMap((person) => blockerOf(person) ?? []);
    const ready = chosen.length - findings.length;
    return {
      data: {
        checked: chosen.length,
        could_be_paid_today: ready,
        not_yet: tally(findings),
        ...(codes?.length
          ? {
              people: chosen.map((person) => ({
                person: givePerson(context, person),
                pay_state: person.payState,
              })),
            }
          : {}),
      },
      summary: `${ready} of ${people(chosen.length)} could be paid today.`,
      cards: [findingsCard("Who cannot be paid yet", people(chosen.length), findings)],
      about: { people: chosen.length, ready },
    };
  },
});

export const checkWalletDestinations = defineTool({
  name: "check_wallet_destinations",
  label: "Checking pay wallets",
  description:
    "Checks where people are paid: who has not chosen a pay wallet, whose wallet still has to be approved, whether an address is not valid, and whether two people share one. You never get an address.",
  input: z.object({
    kind: z
      .enum(["employee", "contractor"])
      .optional()
      .describe("Leave out for everyone, which is one check and not two"),
  }),
  async run({ kind }, context) {
    const staff = (await context.records.staff()).filter((person) => isTeam(person, kind));
    const about = staff.filter(({ payState }) => ["no_wallet", "unapproved"].includes(payState));
    const findings = sortFindings([
      ...about.flatMap((person) => blockerOf(person) ?? []),
      ...staff
        .filter(({ payout }) => payout !== null && !isAddress(payout, { strict: false }))
        .map((person): Finding => ({
          code: "invalid_wallet",
          level: "error",
          who: person.name,
          href: personHref(person.id),
          what: "Has a pay wallet that is not a valid address",
          why: "Nothing can be sent to it.",
          fix: "Ask them to choose their pay wallet again in their portal.",
        })),
      ...duplicates(staff).filter(({ code }) => code === "same_wallet"),
    ]);
    const missing = about.filter(({ payState }) => payState === "no_wallet").length;
    const waiting = staff.filter(({ payState }) => payState === "invited").length;
    return {
      data: {
        checked: staff.length,
        without_pay_wallet: missing,
        have_not_joined_yet: waiting,
        ...forModel(findings),
      },
      summary: `Checked ${people(staff.length)}. ${foundInWords(findings)}${
        waiting > 0
          ? ` ${people(waiting)} ${waiting === 1 ? "has" : "have"} not joined yet, and choose a wallet when they do.`
          : ""
      }`,
      cards: [
        findingsCard("Pay wallets", people(staff.length), findings),
        ...(waiting > 0
          ? [
              {
                kind: "people" as const,
                title: "Not joined yet",
                people: staff
                  .filter(({ payState }) => payState === "invited")
                  .slice(0, SHOWN)
                  .map((person) => personRow(person)),
                more: Math.max(waiting - SHOWN, 0),
                empty: "",
              },
            ]
          : []),
      ],
      about: { people: staff.length, ...counted(findings) },
    };
  },
});

export const comparePayrollCycles = defineTool({
  name: "compare_payroll_cycles",
  label: "Comparing with the previous cycle",
  description:
    "Compares one payroll with the one before it on the same schedule: who is new, who is missing, whose pay moved and whether that is unusual (25% or more). Give a pay run or a schedule, or nothing for the next one due. The person sees the amounts; you get counts and directions.",
  input: z.object({
    run: reference("run").optional(),
    schedule: reference("schedule").optional(),
  }),
  async run(input, context): Promise<ToolResult> {
    const target = await chooseCycle(input, context);
    if (!target) {
      return {
        data: { compared: false, reason: "No schedule has a cycle to compare." },
        summary: "There is no payroll from a schedule to compare yet.",
      };
    }
    const { name, lines, previous, payDate } = target;
    const now = lines.filter(({ excluded }) => excluded === null).length;
    if (!context.may.readPay) {
      return {
        data: { compared: false, reason: "This person may not read pay, so amounts stay closed." },
        summary: `${name} pays ${people(now)}. Comparing amounts takes permission to read pay, which your role does not have here.`,
      };
    }
    if (!previous) {
      return {
        data: {
          compared: false,
          people_now: now,
          reason: "No earlier payroll of this schedule was approved or paid.",
        },
        summary: `${name} pays ${people(now)}. No earlier payroll of this schedule was approved or paid, so there is nothing to compare it with.`,
      };
    }
    const { review, findings } = await inspect(context, {
      kind: "regular",
      payDate,
      lines,
      previous,
    });
    const rows = changeRows(lines, review, previous);
    const of = (kind: string) => rows.filter(({ change }) => change === kind).length;
    const changed = rows.filter(({ percent }) => percent !== null);
    const unusual = review.changes.filter((c) => c.kind === "changed" && c.unusual).length;
    const before = previous.people.reduce((sum, { amount }) => sum + amount, 0n);
    const compared = findings.filter(({ code }) =>
      ["unusual_change", "missing_person", "headcount"].includes(code),
    );
    return {
      data: {
        compared: true,
        pay_date: payDate,
        people_now: now,
        people_last_time: previous.people.length,
        new_since_last_time: of("new"),
        paid_last_time_and_missing_now: of("missing"),
        pay_went_up: changed.filter(({ percent }) => percent! >= 0).length,
        pay_went_down: changed.filter(({ percent }) => percent! < 0).length,
        unusual_changes: unusual,
        total: review.total === before ? "same" : review.total > before ? "higher" : "lower",
      },
      summary:
        rows.length === 0
          ? `${name} pays the same ${people(now)} the same as last time.`
          : `${name}: ${[
              of("new") > 0 && `${of("new")} new`,
              of("missing") > 0 && `${of("missing")} missing since last time`,
              of("changed") > 0 &&
                `${of("changed")} with another amount, ${unusual} of them unusual`,
            ]
              .filter(Boolean)
              .join(", ")}.`,
      cards: [
        {
          kind: "comparison",
          title: "Compared with the previous cycle",
          now: { name, people: now, total: money(review.total) },
          before: { name: previous.name, people: previous.people.length, total: money(before) },
          changes: rows.slice(0, SHOWN),
          more: Math.max(rows.length - SHOWN, 0),
        },
        ...(compared.length > 0 ? [findingsCard("Worth a look", people(now), compared)] : []),
      ],
      about: { people: now, changes: rows.length, unusual },
    };
  },
});

type Cycle = {
  name: string;
  payDate: string;
  lines: ReturnType<typeof toLines>;
  previous: Previous;
};
/** The run or cycle that was asked for, or else what is due first: prepared, planned, then past. */
async function chooseCycle(
  { run: code, schedule }: { run?: string | undefined; schedule?: string | undefined },
  context: ToolContext,
): Promise<Cycle | null> {
  const { records } = context;
  const fromRun = (run: PayRun): Cycle => ({
    name: run.name,
    payDate: run.payDate,
    lines: toLines(run),
    previous: run.previous,
  });
  const next = async (planId: string): Promise<Cycle | null> => {
    const plan = (await records.schedules()).find(({ id }) => id === planId);
    const cycle = plan && (await cycleAhead(records, plan));
    return cycle ? { ...cycle, name: cycleName(cycle.plan, cycle.payDate) } : null;
  };
  if (code) return fromRun(await findRun(context, code));
  if (schedule) return next((await findSchedule(context, schedule)).id);
  const runs = (await records.runs()).filter(({ planId }) => planId !== null);
  const open = runs.filter(isEditable).at(-1);
  if (open) return fromRun((await records.run(open.id))!);
  const soonest = (await records.upcoming())[0];
  const ahead = soonest && (await next(soonest.planId));
  if (ahead) return ahead;
  const latest = runs.find(({ status }) => status !== "cancelled");
  return latest ? fromRun((await records.run(latest.id))!) : null;
}

export const getPayrollDraft = defineTool({
  name: "get_payroll_draft",
  label: "Opening the draft",
  description:
    "One pay run that is still being prepared: its people, what the checks say about it, and what is left to do. Without a reference it takes the one due first.",
  input: z.object({ run: reference("run").optional() }),
  async run(input, context): Promise<ToolResult> {
    const runs = await context.records.runs();
    const due = runs.filter(isEditable).sort((a, b) => a.payDate.localeCompare(b.payDate))[0];
    const run = input.run
      ? await findRun(context, input.run)
      : due && (await context.records.run(due.id));
    if (!run) {
      return {
        data: { found: false },
        summary: "No pay run is being prepared at the moment.",
      };
    }
    const summary = runs.find(({ id }) => id === run.id)!;
    const findings = isEditable(run) ? await inspectRun(context, run) : [];
    const undecided = context.may.readPay
      ? toLines(run).filter(
          (line) => line.excluded === null && !readAllocation(line, TOKEN.decimals).ok,
        ).length
      : null;
    return {
      data: {
        found: true,
        run: giveRun(context, run),
        kind: run.kind,
        state: runDisplay(run).label,
        pay_date: run.payDate,
        people_included: summary.people,
        people_left_out: run.items.length - summary.people,
        without_an_amount: undecided ?? "not visible to this person",
        ...forModel(findings),
      },
      summary:
        `${run.name}: ${runDisplay(run).label.toLowerCase()}, ${people(summary.people)}. ${isEditable(run) ? foundInWords(findings) : ""}`.trim(),
      cards: [
        {
          kind: "runs",
          title: "Pay run",
          runs: [
            {
              id: run.id,
              name: run.name,
              kind: run.kind,
              status: run.status,
              submittedAt: run.submittedAt,
              payDate: run.payDate,
              people: summary.people,
            },
          ],
          empty: "",
        },
        ...(findings.length > 0
          ? [findingsCard("What the checks say", people(run.items.length), findings)]
          : []),
      ],
      about: { people: summary.people, ...counted(findings) },
    };
  },
});

const PEOPLE_FIELD: Record<string, { why: string; fix: string }> = {
  wallet: {
    why: "The invitation goes to this wallet, and only that wallet can accept it.",
    fix: "Ask them for the address they will sign in with. It starts with 0x.",
  },
  staffNumber: {
    why: "A staff number has to point to one person.",
    fix: "Give each person a number of their own, or leave it empty.",
  },
};

/** Whether a file is a list of people to add. Payroll files have amounts for people we know. */
function peopleFile(text: string) {
  const read = readPeople(text);
  return read.ok ? read : null;
}

export const checkImport = defineTool({
  name: "check_import",
  label: "Checking the file",
  description:
    "Checks the CSV file attached to this message against the records CONFPAY has: rows that match nobody, people who are in it twice, amounts that cannot be read, wallets that differ, people who cannot be paid. You get what is wrong in which rows, and never what a cell says.",
  input: z.object({
    holds: z
      .enum(["auto", "amounts", "new_people"])
      .default("auto")
      .describe("amounts: what to pay people already on record. new_people: people to invite"),
  }),
  async run({ holds }, context): Promise<ToolResult> {
    const { file, records } = context;
    if (!file) throw new ToolProblem("No file is attached to this message. Ask them to attach it.");
    const newcomers = holds === "amounts" ? null : peopleFile(file.text);
    if (newcomers || holds === "new_people") return checkNewPeople(file.text, context);

    const read = readFile(file.text);
    if (!read.ok) throw new ToolProblem(read.message);
    const problem = mappingProblem(read.mapping);
    if (problem) {
      throw new ToolProblem(
        `The columns are not clear. ${problem} They can choose the columns themselves when they import the file in a pay run.`,
      );
    }
    const staff = await records.staff();
    const rows = toRows(read.file, read.mapping, staff);
    const issues = checkRows(rows, staff, TOKEN);
    const findings = sortFindings(
      rows.flatMap(({ number, who }, index) =>
        issues[index]!.map((issue) => fromRow(number, who, issue)),
      ),
    );
    const usable = issues.filter((own) => own.every(({ level }) => level !== "problem")).length;
    const named = new Set(rows.flatMap(({ workerId }) => workerId ?? []));
    const absent = staff.filter(({ id, payState }) => payState === "ready" && !named.has(id));
    return {
      data: {
        holds: "amounts",
        rows: rows.length,
        rows_without_a_problem: usable,
        rows_with_a_problem: rows.length - usable,
        columns_not_recognised: read.mapping.filter((field) => field === null).length,
        people_ready_to_pay_who_are_not_in_the_file: absent.length,
        problems_by_row: byRow(
          rows.map(({ number }, index) => [number, issues[index]!.map(({ code }) => code)]),
        ),
        ...forModel(findings),
      },
      summary: `${count(usable, "row")} of ${rows.length} can be used. ${foundInWords(findings)}`,
      cards: [
        {
          kind: "file",
          title: file.name,
          rows: rows.length,
          usable,
          findings: findings.slice(0, SHOWN),
          more: Math.max(findings.length - SHOWN, 0),
          href: "/app/employer/payroll/new",
          action: "Import it into a pay run",
        },
        ...(absent.length > 0
          ? [
              {
                kind: "people" as const,
                title: "Could be paid, and not in this file",
                people: absent.slice(0, SHOWN).map((person) => personRow(person)),
                more: Math.max(absent.length - SHOWN, 0),
                empty: "",
              },
            ]
          : []),
      ],
      about: { rows: rows.length, usable, ...counted(findings) },
    };
  },
});

const byRow = (rows: readonly (readonly [number, readonly string[]])[]) =>
  rows
    .filter(([, codes]) => codes.length > 0)
    .slice(0, 60)
    .map(([row, codes]) => ({ row, codes: [...new Set(codes)] }));

async function checkNewPeople(text: string, context: ToolContext): Promise<ToolResult> {
  const read = readPeople(text);
  if (!read.ok) throw new ToolProblem(read.message);
  const staff = await context.records.staff();
  const lower = (values: (string | null)[]) =>
    new Set(values.flatMap((value) => value?.toLowerCase() ?? []));
  const issues = reviewPeople(read.people, {
    wallets: lower(staff.map(({ wallet }) => wallet)),
    staffNumbers: lower(staff.map(({ staffNumber }) => staffNumber)),
  });
  const names = new Set(staff.map(({ name }) => name.toLowerCase().trim()));
  const findings = sortFindings([
    ...issues.map(({ row, field, message }): Finding => ({
      code: `row_${field}`,
      level: "error",
      who: `Row ${row + 2}${read.people[row]!.fullName ? `, ${read.people[row]!.fullName}` : ""}`,
      what: `${FIELD_LABELS[field]}: ${message}`,
      why:
        PEOPLE_FIELD[field]?.why ??
        "The whole list is added or none of it, so every row has to be right.",
      fix: PEOPLE_FIELD[field]?.fix ?? "Correct it in the file, or on the import page.",
    })),
    ...read.people.flatMap(({ fullName }, row): Finding[] =>
      names.has(fullName.toLowerCase().trim())
        ? [
            {
              code: "name_on_record",
              level: "look",
              who: `Row ${row + 2}, ${fullName}`,
              what: "Someone in your workforce has this name already",
              why: "It may be the same person, added a second time.",
              fix: "Compare the wallets. Take the row out if it is one person.",
            },
          ]
        : [],
    ),
  ]);
  const wrong = new Set(issues.map(({ row }) => row));
  const usable = read.people.length - wrong.size;
  return {
    data: {
      holds: "new_people",
      rows: read.people.length,
      rows_without_a_problem: usable,
      rows_with_a_problem: wrong.size,
      columns_not_recognised: read.columns.filter(({ field }) => field === null).length,
      problems_by_row: byRow(
        [...wrong].map((row) => [
          row + 2,
          issues.filter((issue) => issue.row === row).map(({ field }) => field),
        ]),
      ),
      ...forModel(findings),
    },
    summary: `${count(usable, "row")} of ${read.people.length} can be added. ${foundInWords(findings)}`,
    cards: [
      {
        kind: "file",
        title: context.file!.name,
        rows: read.people.length,
        usable,
        findings: findings.slice(0, SHOWN),
        more: Math.max(findings.length - SHOWN, 0),
        href: "/app/employer/workforce/import" as Route,
        action: "Open the import page",
      },
    ],
    about: { rows: read.people.length, usable, ...counted(findings) },
  };
}
