import { ArrowUpRight, FileText, ReceiptText } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, ViewTransition } from "react";
import { chain } from "@/blockchain/network";
import { ActionButton } from "@/components/action-button";
import { AnimatedCard } from "@/components/motion/animated-card";
import { PaymentStatusBadge } from "@/components/product/payment-status";
import { Avatar } from "@/components/product/person";
import { Badge } from "@/components/ui/badge";
import { CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { pageHref, PageLinks } from "@/components/ui/page-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { BackLink } from "@/components/workspace/back-link";
import { employerModules } from "@/config/modules";
import {
  managesOrganisation,
  readsAuditLog,
  readsPay,
  ROLE_DETAILS,
  runsWorkforce,
} from "@/features/access/roles";
import { getActivityPage } from "@/features/activity/activity";
import { ActivityList } from "@/features/activity/activity-list";
import { DocumentList } from "@/features/documents/document-list";
import { getDocuments } from "@/features/documents/queries";
import { isAboutPay, PERSON_KINDS } from "@/features/documents/schema";
import { UploadDialog } from "@/features/documents/upload-dialog";
import { PAY_FREQUENCIES } from "@/features/organisation/schema";
import { progressOf } from "@/features/payments/progress";
import { getPaymentPage } from "@/features/payments/queries";
import { revokeInvitation } from "@/features/people/actions";
import { CopyLink } from "@/features/people/copy-link";
import { invitationLink } from "@/features/people/invitation-link";
import { AgreedPay } from "@/features/workforce/agreed-pay";
import { EMPLOYMENT_BASES, labelOf } from "@/features/workforce/fields";
import { EmailInvitationButton } from "@/features/mail/email-invitation";
import { canEmailInvitations } from "@/features/mail/queries";
import { InviteAgainButton } from "@/features/workforce/invite-again";
import { PAY_STATES } from "@/features/workforce/pay-state";
import { PayoutCard } from "@/features/workforce/payout-card";
import {
  getOrganisationSettings,
  getWorker,
  getWorkforceSummary,
} from "@/features/workforce/queries";
import { WorkerEditor } from "@/features/workforce/worker-editor";
import { EligibilitySwitch, WorkerStatusDialog } from "@/features/workforce/worker-status";
import { formatDate } from "@/lib/format-date";
import { cutPage, pageFrom } from "@/lib/pages";
import { requireWorkspace } from "@/server/auth/session";
import { sealingConfigured } from "@/server/sealed";

const { workforce, payments: paymentsModule } = employerModules;

export const metadata: Metadata = { title: "Person" };

/** This page holds several lists, each on a page of its own. */
const LISTS = ["payments", "documents", "history"] as const;
const SIZE = 6;
const NONE = cutPage([], 1, SIZE);

export default async function WorkerPage({
  params,
  searchParams,
}: PageProps<"/app/employer/workforce/[workerId]">) {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  const { workerId } = await params;
  const worker = await getWorker(organisationId, workerId).catch(() => null);
  // Also where someone lands after deleting the person they were looking at.
  if (!worker) redirect(workforce.href);

  const { userId, name, status } = worker;
  const pages = await searchParams;
  const pageOf = (list: (typeof LISTS)[number]) => ({ page: pageFrom(pages[list]), size: SIZE });
  const linkTo = (list: (typeof LISTS)[number]) => (to: number) =>
    pageHref(`${workforce.href}/${workerId}`, list, to, {
      name: list,
      keep: Object.fromEntries(
        LISTS.filter((other) => other !== list && pageFrom(pages[other]) > 1).map((other) => [
          other,
          String(pageFrom(pages[other])),
        ]),
      ),
    });
  const [settings, summary, payments, documents, activity, emails] = await Promise.all([
    getOrganisationSettings(organisationId),
    getWorkforceSummary(organisationId),
    userId ? getPaymentPage(organisationId, { recipientId: userId, ...pageOf("payments") }) : NONE,
    getDocuments(organisationId, { workerId }, pageOf("documents").page, SIZE),
    readsAuditLog(role) && userId
      ? getActivityPage(organisationId, { subjectId: userId, ...pageOf("history") })
      : NONE,
    status === "invited" && canEmailInvitations(organisationId),
  ]);
  // Nobody but an owner changes their own record. The database holds to that as well.
  const edits = runsWorkforce(role) && (role === "owner" || userId !== session.userId);
  const mayReadPay = readsPay(role, settings);
  const kinds = PERSON_KINDS.filter(({ value }) => mayReadPay || !isAboutPay(value));
  const state = PAY_STATES[worker.payState];
  const facts = [
    ["Job title", worker.jobTitle],
    ["Department", worker.department],
    ["Employment basis", labelOf(EMPLOYMENT_BASES, worker.employmentBasis)],
    ["Start date", worker.startDate && formatDate(worker.startDate)],
    ...(worker.endDate ? [["Last day", formatDate(worker.endDate)]] : []),
    ["Staff number", worker.staffNumber],
    ["Pay cycle", labelOf(PAY_FREQUENCIES, worker.payFrequency) ?? "Same as the organisation"],
    ["Contact email", worker.confirmedEmail ?? worker.email],
  ] as const;

  return (
    <>
      <BackLink href={workforce.href}>{workforce.label}</BackLink>
      <header className="flex flex-wrap items-center gap-5 stage p-5 sm:p-7">
        <ViewTransition name={`person-${workerId}`} share="morph" default="none">
          <Avatar name={name} size="lg" />
        </ViewTransition>
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-page break-words">{name}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Badge>{ROLE_DETAILS[worker.classification].label}</Badge>
            <StatusBadge tone={state.tone} icon={state.icon}>
              {state.label}
            </StatusBadge>
          </div>
        </div>
        {edits && (status === "invited" || worker.hasAccess) ? (
          <WorkerStatusDialog
            organisationId={organisationId}
            worker={{ id: workerId, userId, name, status, classification: worker.classification }}
          />
        ) : null}
      </header>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <AnimatedCard index={0}>
            <CardHeader
              title="Employment"
              action={
                edits && status !== "ended" ? (
                  <WorkerEditor
                    workerId={workerId}
                    departments={summary.departments.flatMap((entry) => entry.name ?? [])}
                    details={{
                      fullName: worker.recordedName ?? name,
                      contactEmail: worker.email ?? "",
                      staffNumber: worker.staffNumber ?? "",
                      jobTitle: worker.jobTitle ?? "",
                      department: worker.department ?? "",
                      employmentBasis: worker.employmentBasis ?? "",
                      startDate: worker.startDate ?? "",
                      payFrequency: worker.payFrequency ?? "",
                    }}
                  />
                ) : null
              }
            />
            <dl className="mt-2 divide-y border-t text-sm">
              {facts.map(([term, detail]) => (
                <div key={term} className="flex justify-between gap-4 px-5 py-3">
                  <dt className="shrink-0 text-muted-foreground">{term}</dt>
                  <dd className="min-w-0 text-right break-words">
                    {detail ?? <span className="text-muted-foreground">Not recorded</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {edits && (status === "active" || status === "invited") ? (
              <div className="border-t px-5 py-4">
                <EligibilitySwitch
                  key={String(worker.eligible)}
                  workerId={workerId}
                  eligible={worker.eligible}
                />
              </div>
            ) : null}
          </AnimatedCard>
          {mayReadPay ? (
            <AnimatedCard index={1}>
              <CardHeader title="Agreed pay" />
              {sealingConfigured ? (
                <AgreedPay
                  workerId={workerId}
                  records={worker.payRecords}
                  editable={edits && status !== "ended"}
                />
              ) : (
                <p className="px-5 pt-2 pb-5 text-sm text-muted-foreground">
                  Not switched on. Whoever runs this site has to set its encryption key first.
                </p>
              )}
            </AnimatedCard>
          ) : null}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <AnimatedCard index={1}>
            <CardHeader title="Signs in with" />
            <div className="px-5 pt-2 pb-5 text-sm">
              {worker.wallet ? (
                <ExplorerLink address={worker.wallet} />
              ) : (
                <p className="text-muted-foreground">Joined before wallets</p>
              )}
              {status === "invited" ? (
                <div className="mt-3 rounded-md bg-subtle p-4">
                  <InvitationState invitation={worker.invitation} />
                  {edits ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {worker.invitation?.open &&
                      new Date(worker.invitation.expiresAt) > new Date() ? (
                        <CopyLink link={invitationLink(worker.invitation.id)} size="sm" />
                      ) : null}
                      {emails &&
                      worker.invitation?.open &&
                      new Date(worker.invitation.expiresAt) > new Date() ? (
                        <EmailInvitationButton
                          invitationId={worker.invitation.id}
                          who={worker.name}
                          address={worker.email}
                        />
                      ) : null}
                      <InviteAgainButton organisationId={organisationId} workerId={workerId} />
                      {worker.invitation?.open ? (
                        <ActionButton
                          variant="ghost"
                          size="sm"
                          action={revokeInvitation.bind(null, worker.invitation.id)}
                          pendingLabel="Cancelling…"
                        >
                          Cancel invitation
                        </ActionButton>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </AnimatedCard>
          {worker.hasAccess && status !== "ended" ? (
            <AnimatedCard index={2}>
              <PayoutCard
                worker={worker}
                approvalRequired={settings.approve_payout_wallets}
                mayApprove={edits && managesOrganisation(role)}
              />
            </AnimatedCard>
          ) : null}
          <AnimatedCard index={3} id="payments">
            <CardHeader
              title="Payments"
              hint={payments.total > 0 ? "Open one to see your record of the amount" : undefined}
            />
            {payments.total > 0 ? (
              <ul className="mt-2 divide-y border-t">
                {payments.rows.map(({ payment, item }) => (
                  <li key={item.id}>
                    <Link
                      href={`${paymentsModule.href}/${payment.id}` as Route}
                      className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-muted/60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{payment.reference}</span>
                        <span className="block text-xs text-muted-foreground">
                          {formatDate(item.transfer?.confirmedAt ?? payment.createdAt)}
                        </span>
                      </span>
                      <PaymentStatusBadge status={progressOf(payment, item.transfer).status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={ReceiptText} title="Not paid through CONFPAY yet">
                <p>Each payment to {name} will be listed here with where it stands.</p>
              </EmptyState>
            )}
            <PageLinks
              {...payments}
              size={SIZE}
              label="Pages of payments"
              href={linkTo("payments")}
            />
          </AnimatedCard>
          <AnimatedCard index={4} id="documents">
            <CardHeader
              title="Documents"
              action={
                edits && sealingConfigured ? (
                  <UploadDialog
                    organisationId={organisationId}
                    workerId={workerId}
                    kinds={kinds}
                    audience={{ person: name }}
                  />
                ) : null
              }
            />
            {documents.total > 0 ? (
              <div className="mt-2 border-t">
                <DocumentList
                  organisationId={organisationId}
                  documents={documents.rows.map((document) => ({ ...document, manages: edits }))}
                />
                <PageLinks
                  {...documents}
                  size={SIZE}
                  label="Pages of documents"
                  href={linkTo("documents")}
                />
              </div>
            ) : (
              <EmptyState compact icon={FileText} title="No documents">
                <p>
                  {sealingConfigured
                    ? "Contracts, payslips and forms for this person go here."
                    : "Not switched on. Whoever runs this site has to set its encryption key first."}
                </p>
              </EmptyState>
            )}
          </AnimatedCard>
          {activity.total > 0 ? (
            <AnimatedCard index={5} id="history">
              <CardHeader title="History" className="pb-2" />
              <ActivityList entries={activity.rows} />
              <PageLinks
                {...activity}
                size={SIZE}
                label="Pages of history"
                href={linkTo("history")}
              />
            </AnimatedCard>
          ) : null}
        </div>
      </div>
    </>
  );
}

function ExplorerLink({ address }: { address: string }): ReactNode {
  return (
    <a
      href={`${chain.blockExplorers.default.url}/address/${address}`}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs break-all underline underline-offset-4"
    >
      {address}
      <ArrowUpRight aria-hidden className="ml-1 inline size-3.5" />
      <span className="sr-only"> on the block explorer, opens in a new tab</span>
    </a>
  );
}

function InvitationState({
  invitation,
}: {
  invitation: { expiresAt: string; open: boolean } | null;
}) {
  if (!invitation?.open) return <p>No open invitation. Invite them again so they can join.</p>;
  return new Date(invitation.expiresAt) > new Date() ? (
    <p>Invited, until {formatDate(invitation.expiresAt)}. Only this wallet can accept.</p>
  ) : (
    <p>The invitation expired on {formatDate(invitation.expiresAt)}.</p>
  );
}
