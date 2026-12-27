"use client";

import { BadgeDollarSign, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { payrollToken } from "@/blockchain/network";
import { Person } from "@/components/product/person";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { PagedList } from "@/components/ui/paged-list";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { submitAction } from "@/lib/submit-action";
import { formatTokenAmount, parseTokenAmount } from "@/lib/token-amount";
import { savePlan, suggestAmounts } from "./actions";
import { newLine, typed } from "./lines";
import { AmountInput, PeoplePicker } from "./payroll-studio";
import type { Candidate, PayCalendar } from "./queries";
import { isCompleteRule, type Rule } from "./recurrence";
import { SchedulePlanner } from "./schedule-planner";

export type PlanDraft = {
  id: string | null;
  name: string;
  ownerId: string;
  rule: Rule;
  approvals: number;
  separateApprover: boolean;
  members: { workerId: string; base: string }[];
};

/** Everything about a plan: when, who, how much and who agrees. It is saved as one. */
export function PlanForm({
  organisationId,
  plan,
  people,
  owners,
  calendar,
  today,
  approvers,
}: {
  organisationId: string;
  plan: PlanDraft;
  people: Candidate[];
  /** Whoever may look after a plan. */
  owners: { value: string; label: string }[];
  calendar: PayCalendar;
  today: string;
  /** How many people could approve its runs. */
  approvers: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(plan.name);
  const [ownerId, setOwnerId] = useState(plan.ownerId);
  const [rule, setRule] = useState(plan.rule);
  const [approvals, setApprovals] = useState(plan.approvals);
  const [separate, setSeparate] = useState(plan.separateApprover);
  const [members, setMembers] = useState(plan.members);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const { symbol, decimals } = payrollToken;

  const byId = new Map(people.map((person) => [person.id, person]));
  const amounts = members.map(({ base }) => parseTokenAmount(base, decimals));
  const total = amounts.reduce<bigint>((sum, amount) => sum + (amount ?? 0n), 0n);
  const available = approvers - (separate ? 1 : 0);

  const save = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await submitAction(
        savePlan(organisationId, plan.id, {
          name,
          ownerId,
          rule,
          approvals,
          separateApprover: separate,
          members,
        }),
      );
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (!result.ok) return;
      toast({
        tone: "success",
        title: "Schedule saved",
        description: "Here is what happens next.",
      });
      // The form is long, and the next steps stand above it.
      window.scrollTo({ top: 0 });
      if (plan.id === null) router.push(`/app/employer/schedules/${result.data}`);
      else router.refresh();
    });
  };
  const fillFromAgreedPay = () =>
    startTransition(async () => {
      const result = await submitAction(
        suggestAmounts(
          organisationId,
          members.map(({ workerId }) => workerId),
          rule,
        ),
      );
      if (!result) return;
      if (!result.ok) return toast({ tone: "danger", title: result.message });
      const found = new Map(
        result.data.flatMap(({ workerId, amount }) =>
          amount === null ? [] : [[workerId, typed(BigInt(amount))]],
        ),
      );
      setMembers(members.map((m) => ({ ...m, base: found.get(m.workerId) ?? m.base })));
      const missing = members.length - found.size;
      toast({
        title: `${found.size} ${found.size === 1 ? "amount" : "amounts"} filled in`,
        ...(missing > 0
          ? {
              description: `${missing} ${missing === 1 ? "person has" : "people have"} no agreed pay, or an hourly rate.`,
            }
          : {}),
      });
    });

  return (
    <form onSubmit={save} className="space-y-4">
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      <Card className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
        <Field
          label="Name"
          placeholder="Such as Monthly salaries"
          hint="People see this name beside their payday."
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Select
          label="Who looks after it"
          value={ownerId}
          onValueChange={setOwnerId}
          options={owners}
        />
      </Card>

      <Card className="overflow-hidden">
        <SchedulePlanner
          today={today}
          timeZone={calendar.timeZone}
          calendar={{
            workingDays: calendar.workingDays,
            holidays: new Set(calendar.holidays.map(({ day }) => day)),
          }}
          rule={rule}
          onChange={setRule}
        />
      </Card>

      <Card>
        <CardHeader title="Who is paid" hint={`Each time, in ${symbol}`} />
        <div className="p-5 pt-4">
          <PeoplePicker
            people={people.map((person) => newLine(person))}
            selected={new Set(members.map(({ workerId }) => workerId))}
            onToggle={(chosen, add) => {
              const ids = new Set(chosen.map(({ workerId }) => workerId));
              setMembers([
                ...members.filter(({ workerId }) => add || !ids.has(workerId)),
                ...(add
                  ? [...ids]
                      .filter((id) => !members.some(({ workerId }) => workerId === id))
                      .map((workerId) => ({ workerId, base: "" }))
                  : []),
              ]);
            }}
          />
        </div>
        {members.length > 0 ? (
          <div className="border-t">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <p className="text-sm">
                <span className="font-semibold tabular-nums">
                  {formatTokenAmount(total, decimals)} {symbol}
                </span>{" "}
                <span className="text-muted-foreground">
                  each time, for {members.length} {members.length === 1 ? "person" : "people"}
                </span>
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !isCompleteRule(rule)}
                onClick={fillFromAgreedPay}
              >
                <BadgeDollarSign aria-hidden /> Use agreed pay
              </Button>
            </div>
            <PagedList size={20} className="divide-y border-t">
              {members.map(({ workerId, base }, index) => {
                const person = byId.get(workerId);
                if (!person) return null;
                const { reason, label } = PAY_STATES[person.payState];
                return (
                  <li
                    key={workerId}
                    className="flex flex-col gap-3 px-5 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className="flex min-w-0 items-center justify-between gap-3 sm:flex-1">
                      <Person name={person.name} detail={person.detail} />
                      {reason ? <StatusBadge tone="warning">{label}</StatusBadge> : null}
                    </span>
                    <div className="sm:w-56">
                      <AmountInput
                        label={`Regular pay for ${person.name}`}
                        symbol={symbol}
                        value={base}
                        invalid={base.trim() !== "" && amounts[index] === null}
                        onChange={(value) =>
                          setMembers(
                            members.map((m) =>
                              m.workerId === workerId ? { ...m, base: value } : m,
                            ),
                          )
                        }
                      />
                    </div>
                  </li>
                );
              })}
            </PagedList>
            <p className="border-t px-5 py-4 text-sm text-muted-foreground">
              Leave an amount empty when it changes each time. The run then waits for you to fill it
              in. Bonuses and adjustments are added in the run itself.
            </p>
          </div>
        ) : null}
      </Card>

      <Card className="grid gap-6 p-5 sm:grid-cols-2 sm:p-6">
        <Select
          label="Approvals each run needs"
          value={String(approvals)}
          onValueChange={(value) => setApprovals(Number(value))}
          options={["1", "2", "3"].map((value) => ({
            value,
            label: value === "1" ? "One" : value === "2" ? "Two" : "Three",
          }))}
        />
        <Switch
          label="Someone else has to approve"
          hint="Not whoever sent the run on"
          checked={separate}
          onCheckedChange={setSeparate}
        />
        {available < approvals ? (
          <Alert className="sm:col-span-2">
            Only {Math.max(available, 0)} {available === 1 ? "person" : "people"} could approve such
            a run. Add an administrator in settings, or ask for fewer approvals.
          </Alert>
        ) : null}
        <p className="text-sm text-muted-foreground sm:col-span-2">
          Runs are prepared by themselves, also when nobody has CONFPAY open. Nothing is ever paid
          by itself: every run waits for approval, then for a signature from a wallet you appointed.
        </p>
      </Card>

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="accent"
          size="lg"
          disabled={busy || !isCompleteRule(rule) || name.trim() === ""}
        >
          <Save aria-hidden /> {busy ? "Saving…" : plan.id ? "Save changes" : "Start this schedule"}
        </Button>
      </div>
    </form>
  );
}
