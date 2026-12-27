import { CircleCheck, FileSpreadsheet, FileUp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { payrollToken } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Person } from "@/components/product/person";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { PagedList } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import { preparesPayroll, runsWorkforce } from "@/features/access/roles";
import { CopilotHints } from "@/features/copilot/copilot-hints";
import { PrivacyFacts } from "@/features/money/privacy-facts";
import { getOrganisation } from "@/features/organisation/queries";
import { ApprovalCard } from "@/features/payments/approval-card";
import { maySend } from "@/features/payments/progress";
import { type Payee, toPayee } from "@/features/payments/payee";
import {
  getExecution,
  getPayment,
  getPaymentControls,
  type Payment,
} from "@/features/payments/queries";
import { totalOf } from "@/features/payroll/allocation";
import { carriedPayments } from "@/features/payroll/carried";
import { flagsOf, toLines } from "@/features/payroll/lines";
import { getCandidates, getRun, type PayRun } from "@/features/payroll/queries";
import { approvalCheck, countApprovers, getPayrollReadiness } from "@/features/payroll/readiness";
import { RunActions } from "@/features/payroll/run-actions";
import { RunEditor } from "@/features/payroll/run-editor";
import { RunStatusBadge } from "@/features/payroll/run-list";
import { RunPayments } from "@/features/payroll/run-payments";
import { RunProgress } from "@/features/payroll/run-progress";
import { canBeHeld, isEditable, kindLabel, runDisplay } from "@/features/payroll/runs";
import { getOrganisationSettings } from "@/features/workforce/queries";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { formatTokenAmount } from "@/lib/token-amount";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

export const metadata: Metadata = { title: "Pay run" };

export default async function RunPage({ params }: PageProps<"/app/employer/payroll/[runId]">) {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const id = z.uuid().safeParse((await params).runId);
  if (!id.success) notFound();
  const [run, settings] = await Promise.all([
    getRun(organisationId, id.data),
    getOrganisationSettings(organisationId),
  ]);
  if (!run) notFound();

  const prepares = preparesPayroll(role, settings);
  const editing = prepares && isEditable(run) && !run.unreadable;
  return (
    <>
      <BackLink href={employerModules.payroll.href}>Payroll</BackLink>
      <PageHeading title={run.name} action={<RunStatusBadge run={run} />}>
        {kindLabel(run.kind)}, for {formatDate(run.payDate)}
        {run.plan ? (
          <>
            , from{" "}
            <Link href={`/app/employer/schedules/${run.plan.id}`} className="underline">
              {run.plan.name}
            </Link>
          </>
        ) : null}
        {run.correctsId ? (
          <>
            , correcting{" "}
            <Link href={`/app/employer/payroll/${run.correctsId}`} className="underline">
              an earlier run
            </Link>
          </>
        ) : null}
      </PageHeading>
      <div className="mb-6">
        <RunProgress
          run={run}
          {...(run.heldStatus
            ? { resumesAs: { status: run.heldStatus, submittedAt: run.submittedAt } }
            : {})}
        />
      </div>
      <Notices run={run} />
      {run.status === "cancelled" ? null : (
        <CopilotHints
          tasks={
            run.batches.length > 0
              ? ["payment", "changes"]
              : run.plan
                ? ["changes", "check"]
                : ["check"]
          }
          subject={{ kind: "run", id: run.id }}
          className="mb-4"
        />
      )}
      {editing ? (
        <Editing run={run} organisationId={organisationId} />
      ) : (
        <Locked
          run={run}
          organisationId={organisationId}
          prepares={prepares}
          viewer={{ ...session, role }}
        />
      )}
      {editing ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Records run={run} />
          <div className="flex flex-wrap items-start justify-end gap-2">
            <RunActions
              organisationId={organisationId}
              run={run}
              may={{
                withdraw: false,
                hold: canBeHeld(run),
                resume: false,
                cancel: true,
                resubmit: false,
              }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

function Notices({ run }: { run: PayRun }) {
  const notice =
    run.status === "rejected"
      ? "An approver rejected this run. Change what was wrong, and send it again."
      : run.status === "cancelled"
        ? `This run was cancelled: ${run.closedReason ?? "no reason was given"}.`
        : run.status === "paused"
          ? "This run is on hold. Nobody can sign for it or pay from it until someone resumes it."
          : run.unreadable && !sealingConfigured
            ? "The amounts cannot be opened: this site has no encryption key."
            : run.late && isEditable(run)
              ? "Its cut-off had passed before this run could be prepared. Check the pay date."
              : null;
  return notice ? (
    <Alert className="mb-4" variant={run.status === "rejected" ? "danger" : undefined}>
      {notice}
    </Alert>
  ) : null;
}

async function Editing({ run, organisationId }: { run: PayRun; organisationId: string }) {
  const [people, { checks, organisation }, controls] = await Promise.all([
    getCandidates(organisationId),
    getPayrollReadiness(organisationId),
    getPaymentControls(organisationId),
  ]);
  const separate = run.separateApprover || controls.policy.requesterMayApprove === "no";
  const { userId } = await requireWorkspace("employer").then(({ session }) => session);
  const approvals = Math.max(run.approvals, Number(controls.policy.approvals));
  const approvers = await countApprovers(organisationId, separate ? userId : null);
  return (
    <RunEditor
      organisationId={organisationId}
      people={people}
      treasury={organisation.treasury?.verifiedAt ? organisation.treasury.address : null}
      readiness={[...checks.slice(0, 2), approvalCheck(approvals, approvers)]}
      run={{
        id: run.id,
        version: run.version,
        name: run.name,
        payDate: run.payDate,
        lines: toLines(run),
        flags: flagsOf(run),
        plan: run.plan,
        previous: run.previous,
        approvals,
      }}
    />
  );
}

async function Locked({
  run,
  organisationId,
  prepares,
  viewer,
}: {
  run: PayRun;
  organisationId: string;
  prepares: boolean;
  viewer: Parameters<typeof ApprovalCard>[0]["viewer"];
}) {
  const requestIds = run.batches.map(({ requestId }) => requestId);
  const [controls, organisation, payments, execution] = await Promise.all([
    getPaymentControls(organisationId),
    getOrganisation(organisationId),
    Promise.all(requestIds.map((id) => getPayment(organisationId, id))),
    getExecution(requestIds),
  ]);
  const requests = payments.filter((payment): payment is Payment => payment !== null);
  const latest = requests[0] ?? null;
  const carried = carriedPayments(run, requests);

  const held = run.status === "paused";
  const authorised = latest?.status === "authorised";
  const expired = latest !== null && new Date(latest.expiresAt) <= new Date();
  const included = run.items.filter(({ excluded }) => excluded === null);
  const left = run.items.filter(({ excluded }) => excluded !== null);
  const list = included.flatMap(({ id, name, detail }): Payee[] => {
    const found = carried.get(id);
    if (!found) return [];
    const { payment, item } = found;
    return [toPayee(payment, { ...item, name }, execution?.attempts ?? null, { key: id, detail })];
  });
  const started = list.some(({ item }) => item.transfer !== null);
  const moved = list.some(({ item }) => !maySend(item.transfer));
  const paying = latest !== null && (authorised || started);
  const total = paying
    ? list.reduce((sum, { item }) => sum + item.amount, 0n)
    : included.every(({ allocation }) => allocation)
      ? included.reduce((sum, { allocation }) => sum + totalOf(allocation!), 0n)
      : latest
        ? list.reduce((sum, { item }) => sum + item.amount, 0n)
        : null;
  const { symbol, decimals } = payrollToken;
  const mayRun = runsWorkforce(viewer.role);
  const open = run.status !== "completed" && run.status !== "cancelled";
  const may = {
    resubmit:
      prepares &&
      run.submittedAt === null &&
      (run.status === "partially_completed" || run.status === "failed"),
    withdraw:
      mayRun &&
      run.submittedAt !== null &&
      !started &&
      ["review_required", "approved", "execution_queued"].includes(run.status),
    hold: mayRun && canBeHeld(run),
    resume: mayRun && held,
    cancel: mayRun && open && !moved,
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1.7fr_1fr]">
      <div className="min-w-0 space-y-4">
        {run.status === "completed" ? (
          <Alert variant="success">
            <p className="font-medium">
              {left.length > 0
                ? `Everyone has been paid, except ${left.length} left out`
                : "Everyone in this run has been paid"}
            </p>
            <p>
              Each amount was opened by the treasury and found to be what was owed. This run can no
              longer be changed.
            </p>
          </Alert>
        ) : null}
        {paying ? (
          <ConfidentialProvider>
            <RunPayments
              name={run.name}
              payees={list}
              treasury={latest.treasury}
              requestId={latest.id}
              current={execution !== null}
              lookedAt={execution?.lookedAt ?? null}
              sendable={authorised && !expired && !held}
              maySign={controls.executors.has(viewer.userId)}
              mayLeaveOut={
                prepares && ["partially_completed", "failed", "processing"].includes(run.status)
              }
            />
          </ConfidentialProvider>
        ) : (
          <Card className="overflow-hidden">
            <CardHeader
              title={`${included.length} ${included.length === 1 ? "person" : "people"} to pay`}
            />
            <PagedList className="mt-2 divide-y">
              {included.map((item) => {
                const amount = carried.get(item.id)?.item.amount;
                const known = item.allocation ? totalOf(item.allocation) : amount;
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                  >
                    <Person name={item.name} detail={item.note ?? item.detail} />
                    {known === undefined ? (
                      <span className="shrink-0 text-xs text-muted-foreground">Not shown</span>
                    ) : (
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatTokenAmount(known, decimals)}{" "}
                        <span className="text-xs text-muted-foreground">{symbol}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </PagedList>
            {!prepares && isEditable(run) ? (
              <p className="border-t px-5 py-4 text-sm text-muted-foreground">
                This run is still being prepared by people who may read pay.
              </p>
            ) : null}
          </Card>
        )}
        {left.length > 0 ? (
          <Card>
            <CardHeader title="Left out of this run" />
            <PagedList className="mt-2 divide-y">
              {left.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <Person name={item.name} detail={item.excluded!} />
                  <StatusBadge tone="neutral">Left out</StatusBadge>
                </li>
              ))}
            </PagedList>
          </Card>
        ) : null}
      </div>

      <div className="space-y-4">
        <Card>
          <div className="p-5 sm:p-6">
            <p className="text-sm text-muted-foreground">Total, from your records</p>
            <p className="mt-1 font-display text-3xl font-semibold tabular-nums">
              {total === null ? (
                <ConfidentialAmount
                  symbol={symbol}
                  decimals={decimals}
                  value={{ status: "denied" }}
                />
              ) : (
                <>
                  {formatTokenAmount(total, decimals)}{" "}
                  <span className="text-lg text-muted-foreground">{symbol}</span>
                </>
              )}
            </p>
            {organisation.treasury ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Paid straight from the treasury,{" "}
                <span className="font-mono text-xs break-all">
                  {latest?.treasury ?? organisation.treasury.address}
                </span>
                , to each person&apos;s own wallet.
              </p>
            ) : null}
          </div>
          <PrivacyFacts className="border-t px-5 py-4 sm:px-6" />
        </Card>
        {latest && run.status !== "cancelled" ? (
          <ApprovalCard payment={latest} viewer={viewer} controls={controls} held={held} />
        ) : null}
        {Object.values(may).some(Boolean) ? (
          <Card className="p-5">
            <RunActions organisationId={organisationId} run={run} may={may} />
          </Card>
        ) : null}
        {run.status === "completed" && prepares ? (
          <Card className="space-y-3 p-5 text-sm">
            <p className="text-muted-foreground">
              Was someone paid too little? A finished run is never changed. Make a correction
              instead.
            </p>
            <Button asChild variant="outline" size="sm">
              <Link href={`/app/employer/payroll/new?corrects=${run.id}`}>Make a correction</Link>
            </Button>
          </Card>
        ) : null}
        <Records run={run} />
      </div>
    </div>
  );
}

/** What has happened to a run, and where its amounts came from. */
function Records({ run }: { run: PayRun }) {
  const entries = [
    {
      id: run.id,
      at: run.createdAt,
      icon: CircleCheck,
      title: run.createdBy === null ? "Prepared by its schedule" : "Started by hand",
      actor: null,
    },
    ...run.imports.map((source) => ({
      id: source.id,
      at: source.at,
      icon: FileUp,
      title: `${source.used} of ${source.read} rows from ${source.file}`,
      actor: null,
    })),
    ...run.events.map((event) => {
      const { label, icon } = runDisplay({
        status: event.status,
        submittedAt: event.submitted ? event.at : null,
      });
      return { id: String(event.id), at: event.at, icon, title: label, actor: event.actor };
    }),
    // Sorting keeps what happened in the same moment in the order above.
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <Card>
      <CardHeader title="History" />
      <PagedList size={8} className="space-y-3.5 px-5 pt-2 pb-5 text-sm">
        {entries.map(({ id, at, icon: Icon, title, actor }) => (
          <li key={id} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block break-words">{title}</span>
              <span className="block text-xs text-muted-foreground">
                {formatDateTime(at)}
                {actor ? `, ${actor}` : ""}
              </span>
            </span>
          </li>
        ))}
      </PagedList>
      {run.batches.length > 0 ? (
        <dl className="space-y-2 border-t px-5 py-4 text-xs text-muted-foreground">
          {run.batches.map((batch) => (
            <div key={batch.executionId}>
              <dt className="flex items-center gap-1.5">
                <FileSpreadsheet aria-hidden className="size-3.5" /> Execution {batch.number}{" "}
                <Badge>
                  {batch.payees.length} {batch.payees.length === 1 ? "person" : "people"}
                </Badge>
              </dt>
              <dd className="mt-0.5 font-mono break-all">{batch.executionId}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}
