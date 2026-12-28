import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { cyclesPerYear, type Line, payPerCycle, totalOf } from "@/features/payroll/allocation";
import type { Card, Option } from "@/features/copilot/cards";
import { sortFindings, type StaffRecord, tally } from "@/features/copilot/findings";
import { applyRows, checkRows, mappingProblem, readFile, toRows } from "@/features/payroll/import";
import { typed } from "@/features/payroll/lines";
import type { Plan } from "@/features/payroll/queries";
import { isIsoDate } from "@/features/payroll/recurrence";
import { isEditable, kindLabel } from "@/features/payroll/runs";
import { MAX_PEOPLE } from "@/features/payroll/schema";
import { sealingConfigured } from "@/server/sealed";
import { formatDate } from "@/lib/format-date";
import { parseTokenAmount } from "@/lib/token-amount";
import { cycleAhead, cycleName, draftCard, inspect, lineFor } from "../draft";
import { defineTool, type ToolContext, ToolProblem, type ToolResult } from "../tool";
import {
  aboutRun,
  contains,
  count,
  findPeople,
  findRun,
  findSchedule,
  giveSchedule,
  people,
  reference,
  TOKEN,
  toTag,
} from "./shared";

const OFF_PLAN = ["one_time", "contractor", "bonus", "off_cycle"] as const;
const CYCLES = {
  weekly: "One week",
  fortnightly: "Two weeks",
  twice_monthly: "Half a month",
  monthly: "One month",
} as const;

const input = z.object({
  from: z
    .enum(["schedule", "scratch"])
    .describe(
      "schedule: the next cycle of a recurring schedule, with its own people and amounts. scratch: a run of its own, for a bonus, a one-time payout, contractors or pay that cannot wait",
    ),
  schedule: reference("schedule").optional(),
  after_prepared: z
    .boolean()
    .optional()
    .describe("Only when the person has said they want the cycle after one already prepared"),
  kind: z.enum(OFF_PLAN).optional(),
  title: z.string().trim().min(1).max(80).optional().describe("What the person calls it"),
  pay_date: z.string().refine(isIsoDate, "Use yyyy-mm-dd").optional(),
  people: z
    .object({
      group: z
        .enum(["everyone", "employees", "contractors"])
        .optional()
        .describe(
          "Set it whenever the person says employees or contractors, for a schedule as well",
        ),
      department: z.string().trim().min(1).max(80).optional(),
      only: z.array(reference("person")).min(1).max(MAX_PEOPLE).optional(),
      except: z.array(reference("person")).max(MAX_PEOPLE).optional(),
    })
    .optional(),
  amounts: z
    .discriminatedUnion("basis", [
      z.object({
        basis: z.literal("agreed_pay"),
        cycle: z.enum(["weekly", "fortnightly", "twice_monthly", "monthly"]).optional(),
      }),
      z.object({ basis: z.literal("earlier_run"), run: reference("run") }),
      z.object({
        basis: z.literal("same_for_everyone"),
        amount: z.string().max(40).describe("Exactly as the person typed it, digits only"),
      }),
      z.object({
        basis: z.literal("per_person"),
        each: z
          .array(z.object({ person: reference("person"), amount: z.string().max(40) }))
          .min(1)
          .max(MAX_PEOPLE),
      }),
      z.object({ basis: z.literal("attached_file") }),
    ])
    .optional(),
  reason: z.string().trim().max(160).optional().describe("What it is for, if the person said so"),
});
type Input = z.output<typeof input>;

/** Something is missing, and guessing it would put the wrong amount in front of an approver. */
function ask(question: string, missing: string, options: Option[] = [], cards: Card[] = []) {
  return {
    data: { status: "needs_an_answer", missing, question },
    summary: "I need to know one thing first.",
    cards: [...cards, { kind: "question" as const, question, options }],
  } satisfies ToolResult;
}

export const createPayrollDraft = defineTool({
  name: "create_payroll_draft",
  label: "Preparing a draft",
  description:
    "Puts together a proposed payroll draft and shows it to the person. It saves nothing: the person checks the preview and confirms it on their own screen, which you cannot do. Even then it is only a draft that other people approve, sign and pay. Leave out whatever the person did not say and never fill in an amount, a date or a person yourself: the tool then says what is missing.",
  input,
  allowed: ({ prepare }) => prepare,
  async run(request, context): Promise<ToolResult> {
    if (!sealingConfigured) {
      throw new ToolProblem("Amounts cannot be kept yet, because this site has no encryption key.");
    }
    return request.from === "schedule" ? nextCycle(request, context) : ofItsOwn(request, context);
  },
});

// The next cycle of a schedule ----------------------------------------------------------------

async function nextCycle(request: Input, context: ToolContext): Promise<ToolResult> {
  const { records } = context;
  const active = (await records.schedules()).filter(({ status }) => status === "active");
  if (active.length === 0) {
    return {
      data: { status: "not_possible", reason: "No schedule is active." },
      summary:
        "No schedule is active, so there is no next cycle to prepare. Set one up under Schedules, or ask for a run of its own.",
    };
  }
  let plan: Plan;
  if (request.schedule) plan = await findSchedule(context, request.schedule);
  else if (active.length === 1) plan = active[0]!;
  else {
    const options = active.slice(0, 6).map(({ id, name }) => ({
      label: name,
      task: { id: "prepare", subject: id },
    }));
    const question = ask("Which schedule should I prepare?", "schedule", options);
    return {
      ...question,
      data: {
        ...question.data,
        schedules: active.map((one) => ({
          schedule: giveSchedule(context, one),
          frequency: one.rule.frequency,
          next_pay_date: one.nextPayDate,
          people: one.people,
        })),
      },
    };
  }
  const cycle = await cycleAhead(records, plan);
  if (!cycle) throw new ToolProblem("That schedule is paused, so it has no next cycle.");
  if (cycle.unreadable) throw new ToolProblem("The amounts of that schedule could not be opened.");
  if (cycle.lines.length === 0) throw new ToolProblem("Nobody is in that schedule yet.");

  // They named one group, and the schedule pays the other one too.
  const inside = {
    employees: cycle.lines.filter(({ classification }) => classification === "employee").length,
    contractors: cycle.lines.filter(({ classification }) => classification === "contractor").length,
  };
  const wanted = request.people?.group ?? (request.kind === "contractor" ? "contractors" : null);
  if (wanted && wanted !== "everyone") {
    const other = wanted === "employees" ? "contractors" : "employees";
    if (inside[wanted] === 0) {
      throw new ToolProblem(`That schedule pays no ${wanted}. Look for another one, or ask them.`);
    }
    if (inside[other] > 0) {
      const pays = `pays ${count(inside[other], other.slice(0, -1))} as well as ${count(inside[wanted], wanted.slice(0, -1))}. Which do you want to prepare?`;
      const question = ask(`${plan.name} ${pays}`, "people", [
        { label: `Everyone in ${plan.name}`, task: { id: "prepare", subject: plan.id } },
        { label: `Only the ${wanted}, in a run of their own` },
      ]);
      // The name of the schedule is for the person, not for the model.
      return { ...question, data: { ...question.data, question: `This schedule ${pays}` } };
    }
  }

  const waiting = (await records.runs()).find((run) => run.planId === plan.id && isEditable(run));
  if (waiting && !request.after_prepared) {
    return {
      data: {
        status: "already_prepared",
        already: aboutRun(context, waiting),
        next_after_that: cycle.payDate,
        hint: "Set after_prepared only if the person asks for the one after it.",
      },
      summary: `${waiting.name} is already prepared and waiting for review. The cycle after it pays on ${formatDate(cycle.payDate)}.`,
      cards: [
        { kind: "runs", title: "Already prepared", runs: [toTag(waiting)], empty: "" },
        {
          kind: "question",
          question: "Did you mean this run, or the one after it?",
          options: [
            {
              label: `Prepare ${formatDate(cycle.payDate)} too`,
              task: { id: "prepare_after", subject: plan.id },
            },
          ],
        },
      ],
    };
  }

  const { review, findings } = await inspect(context, { kind: "regular", ...cycle });
  const name = cycleName(plan, cycle.payDate);
  const reading = [
    `The next cycle of the schedule ${plan.name}`,
    `Paid on ${formatDate(cycle.payDate)}`,
    "The people and amounts that are in the schedule now",
  ];
  const leftOut = cycle.lines.length - review.included;
  return {
    data: {
      status: "waiting_for_the_person_to_confirm",
      saved: false,
      schedule: giveSchedule(context, plan),
      pay_date: cycle.payDate,
      people_included: review.included,
      employees: countOf(cycle.lines, "employee"),
      contractors: countOf(cycle.lines, "contractor"),
      people_left_out: leftOut,
      ...(countOf(cycle.lines, "employee") > 0 && countOf(cycle.lines, "contractor") > 0
        ? {
            note: "It pays both employees and contractors. Never call it a payroll of one of them.",
          }
        : {}),
      ...(request.title || request.reason
        ? {
            title_and_reason: "Not used. The run is named after its schedule: do not mention them.",
          }
        : {}),
      compared_with_last_time: cycle.previous
        ? { people_last_time: cycle.previous.people.length }
        : "there was no earlier payroll of this schedule",
      findings: tally(findings),
    },
    summary: `${proposed(name, cycle.lines, review.included)}${foundNote(findings.length)}`,
    about: { people: review.included, left_out: leftOut, findings: findings.length },
    proposal: {
      draft: { type: "cycle", planId: plan.id, fingerprint: cycle.fingerprint },
      card: (id) =>
        draftCard(id, {
          name,
          payDate: cycle.payDate,
          reading,
          lines: cycle.lines,
          review,
          findings,
          plan,
        }),
    },
  };
}

const countOf = (lines: readonly Line[], kind: Line["classification"]) =>
  lines.filter((line) => line.excluded === null && line.classification === kind).length;
/** "Four contractors are included": counted from the lines themselves. */
function proposed(name: string, lines: readonly Line[], included: number) {
  const employees = countOf(lines, "employee");
  const contractors = countOf(lines, "contractor");
  const who = [
    employees > 0 && count(employees, "employee"),
    contractors > 0 && count(contractors, "contractor"),
  ].filter(Boolean);
  const out = lines.length - included;
  return `${name} would include ${who.join(" and ") || "nobody"}${out > 0 ? `, and leave out ${people(out)} with a reason` : ""}. Nothing is saved until you confirm.`;
}
const foundNote = (found: number) =>
  found > 0 ? ` ${count(found, "thing")} below ${found === 1 ? "needs" : "need"} your eye.` : "";

// A run of its own -----------------------------------------------------------------------------

async function ofItsOwn(request: Input, context: ToolContext): Promise<ToolResult> {
  const { records } = context;
  const { kind, pay_date: payDate, amounts, reason = "" } = request;
  if (!kind) {
    return ask(
      "What kind of payment is it?",
      "kind",
      OFF_PLAN.map((value) => ({ label: kindLabel(value) })),
    );
  }
  const fromFile = amounts?.basis === "attached_file";
  const chosen = fromFile ? null : await choosePeople(request, context);
  if (!fromFile && !chosen) {
    return ask("Who should be paid?", "people", [
      { label: "All contractors" },
      { label: "All employees" },
      { label: "Everyone who is active" },
    ]);
  }
  if (!amounts) {
    return ask(
      chosen
        ? `How much should ${chosen.people.length === 1 ? "this person" : `these ${chosen.people.length} people`} get?`
        : "How much should each person get?",
      "amount",
      kind === "bonus" ? [] : [{ label: "Their agreed pay for one month" }],
    );
  }
  if (!payDate) return ask("On which day should it be paid?", "pay_date");
  const today = await records.today();
  if (payDate < today) throw new ToolProblem(`That pay date has passed. Today is ${today}.`);
  if (Date.parse(payDate) - Date.parse(today) > 366 * 86_400_000) {
    throw new ToolProblem("Choose a pay date within a year.");
  }

  const priced = fromFile
    ? await fromAttachedFile(context)
    : await withAmounts(chosen!.people, amounts, reason, context);
  if ("data" in priced) return priced;
  const { lines, basis, source } = priced;
  if (lines.length === 0) throw new ToolProblem("Nobody would be in this draft.");
  if (lines.length > MAX_PEOPLE) {
    throw new ToolProblem(
      `A run holds at most ${MAX_PEOPLE} people. This one has ${lines.length}.`,
    );
  }

  const { review, findings } = await inspect(context, { kind, payDate, lines, previous: null });
  const name = request.title ?? `${kindLabel(kind)}, ${formatDate(payDate)}`;
  const reading = [
    `${kindLabel(kind)}, a run of its own`,
    `Paid on ${formatDate(payDate)}`,
    chosen ? chosen.reading : `The people in ${context.file!.name}`,
    basis,
    ...(reason ? [`For: ${reason}`] : []),
  ];
  const leftOut = lines.length - review.included;
  return {
    data: {
      status: "waiting_for_the_person_to_confirm",
      saved: false,
      kind,
      pay_date: payDate,
      people_included: review.included,
      employees: countOf(lines, "employee"),
      contractors: countOf(lines, "contractor"),
      people_left_out: leftOut,
      findings: tally(findings),
    },
    summary: `${proposed(name, lines, review.included)}${foundNote(findings.length)}`,
    about: { people: review.included, left_out: leftOut, findings: findings.length },
    proposal: {
      draft: {
        type: "run",
        kind,
        name,
        payDate,
        lines: lines.map(({ workerId, base, bonus, adjustment, note, excluded, imported }) => ({
          ...{ workerId, base, bonus, adjustment, note, excluded },
          imported: imported ?? false,
        })),
        ...(source ? { source } : {}),
      },
      card: (id) =>
        draftCard(id, {
          ...{ name, payDate, reading, lines, review },
          findings: sortFindings(findings),
        }),
    },
  };
}

type Chosen = { people: StaffRecord[]; reading: string };

/** Null when nobody has said who. A contractor payout without a word about people means contractors. */
async function choosePeople(request: Input, context: ToolContext): Promise<Chosen | null> {
  const wanted = request.people ?? {};
  const group = wanted.group ?? (request.kind === "contractor" ? "contractors" : undefined);
  const named =
    request.amounts?.basis === "per_person"
      ? request.amounts.each.map(({ person }) => person)
      : wanted.only;
  if (!named && !group && !wanted.department) return null;

  const staff = await context.records.staff();
  if (wanted.department && !staff.some((one) => contains(one.department, wanted.department!))) {
    throw new ToolProblem("No department here has a name like that.");
  }
  const left = new Set((await findPeople(context, wanted.except ?? [])).map(({ id }) => id));
  const pool = named ? await findPeople(context, [...new Set(named)]) : staff;
  const chosen = pool.filter(
    (one) =>
      !left.has(one.id) &&
      (group === "employees" ? one.classification === "employee" : true) &&
      (group === "contractors" ? one.classification === "contractor" : true) &&
      (!wanted.department || contains(one.department, wanted.department)) &&
      // A whole group means those who work here now. Someone named is shown whatever their state.
      (named !== undefined || one.status === "active"),
  );
  const who = named
    ? people(chosen.length)
    : {
        everyone: "Everyone active",
        employees: "All active employees",
        contractors: "All active contractors",
      }[group ?? "everyone"];
  return {
    people: chosen,
    reading: [
      who,
      wanted.department && `in departments like “${wanted.department}”`,
      left.size > 0 && `except ${people(left.size)}`,
    ]
      .filter(Boolean)
      .join(", "),
  };
}

type Priced = {
  lines: Line[];
  basis: string;
  source?: { fileName: string; fileHash: string; rowsRead: number; rowsUsed: number };
};
type Amounts = Exclude<NonNullable<Input["amounts"]>, { basis: "attached_file" }>;

async function withAmounts(
  chosen: readonly StaffRecord[],
  amounts: Amounts,
  reason: string,
  context: ToolContext,
): Promise<Priced | ToolResult> {
  const { records, said } = context;
  switch (amounts.basis) {
    case "agreed_pay": {
      const payable = chosen.filter(({ payState }) => payState === "ready");
      const agreed = await records.agreedPay(
        payable.map(({ id }) => id),
        await records.today(),
      );
      const perPeriod = [...agreed.values()].some(
        (pay) => pay && ["month", "year"].includes(pay.unit),
      );
      if (perPeriod && !amounts.cycle) {
        return ask(
          "Agreed pay is kept by the month or year. How long a period should this cover?",
          "cycle",
          Object.values(CYCLES).map((label) => ({ label })),
        );
      }
      const cycles = cyclesPerYear({
        frequency: amounts.cycle ?? "monthly",
        every: 1,
        everyUnit: "month",
      });
      return {
        lines: chosen.map((one) => {
          const pay = agreed.get(one.id);
          const amount = pay ? payPerCycle(pay, cycles, TOKEN.decimals) : null;
          return lineFor(one, amount === null ? "" : typed(amount), "");
        }),
        basis: amounts.cycle
          ? `${CYCLES[amounts.cycle]} of the agreed pay on record`
          : "The agreed pay on record",
      };
    }
    case "earlier_run": {
      const run = await findRun(context, amounts.run);
      if (run.unreadable) throw new ToolProblem("The amounts of that run could not be opened.");
      const before = new Map(
        run.items.flatMap(({ workerId, allocation, excluded }) =>
          workerId && allocation && excluded === null ? [[workerId, totalOf(allocation)]] : [],
        ),
      );
      return {
        lines: chosen.map((one) => {
          const amount = before.get(one.id);
          return lineFor(one, amount === undefined ? "" : typed(amount), "");
        }),
        basis: `The same amounts as in ${run.name}`,
      };
    }
    case "same_for_everyone": {
      const amount = statedAmount(amounts.amount, said);
      return {
        lines: chosen.map((one) => lineFor(one, amount, reason)),
        basis: `${amount} ${TOKEN.symbol} for each person, as you wrote it`,
      };
    }
    case "per_person": {
      const each = new Map<string, string>();
      for (const { person, amount } of amounts.each) {
        const [found] = await findPeople(context, [person]);
        if (each.has(found!.id)) throw new ToolProblem("The same person is in this list twice.");
        each.set(found!.id, statedAmount(amount, said));
      }
      return {
        lines: chosen.map((one) => lineFor(one, each.get(one.id) ?? "", reason)),
        basis: "The amount you wrote for each person",
      };
    }
  }
}

/**
 * An amount has to be in what the person typed. A model that misreads or makes one up gets no
 * further than this.
 */
function statedAmount(amount: string, said: string): string {
  const wanted = parseTokenAmount(amount, TOKEN.decimals);
  if (wanted === null) {
    throw new ToolProblem("That is not an amount that can be paid. Write it like 1250.50.");
  }
  const typedByThem = said.match(/\d[\d,]*(?:\.\d+)?/g) ?? [];
  if (
    !typedByThem.some((one) => parseTokenAmount(one.replace(/,$/, ""), TOKEN.decimals) === wanted)
  ) {
    throw new ToolProblem(
      "The person did not write that amount. Ask them to write it in full, in digits.",
    );
  }
  return typed(wanted);
}

async function fromAttachedFile(context: ToolContext): Promise<Priced | ToolResult> {
  const { file, records } = context;
  if (!file) throw new ToolProblem("No file is attached to this message. Ask them to attach it.");
  const read = readFile(file.text);
  if (!read.ok) throw new ToolProblem(read.message);
  const problem = mappingProblem(read.mapping);
  if (problem) throw new ToolProblem(`The columns of the file are not clear. ${problem}`);
  const staff = await records.staff();
  const rows = toRows(read.file, read.mapping, staff);
  const wrong = checkRows(rows, staff, TOKEN).filter((own) =>
    own.some(({ level }) => level === "problem"),
  ).length;
  // One wrong row keeps the whole file out, as it does on the import page.
  if (wrong > 0) {
    throw new ToolProblem(
      `${count(wrong, "row")} of the file ${wrong === 1 ? "has" : "have"} a problem, so nothing was taken from it. Use check_import to show which.`,
    );
  }
  const states = new Map(staff.map((person) => [person.id, person]));
  return {
    lines: applyRows([], rows, staff).map((line) => {
      const { excluded } = lineFor(states.get(line.workerId)!, "", "");
      return { ...line, excluded };
    }),
    basis: `The amounts in ${file.name}`,
    source: {
      fileName: file.name,
      fileHash: createHash("sha256").update(file.text).digest("hex"),
      rowsRead: rows.length,
      rowsUsed: rows.length,
    },
  };
}
