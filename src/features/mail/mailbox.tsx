import { CircleSlash, MailCheck, MailWarning } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/format-date";
import { ConnectDialog } from "./connect-dialog";
import { CheckButton, DisconnectButton, TestButton } from "./mailbox-buttons";
import type { MailStatus } from "./queries";
import { BROKEN } from "./words";

/** Which account sends for the organisation, how it is doing, and what can be done about it. */
export function Mailbox({
  status,
  organisationId,
  organisationName,
  manages,
  configured,
  mistyped,
}: {
  status: MailStatus;
  organisationId: string;
  organisationName: string;
  manages: boolean;
  /** Whether this site has what Google wants of an application that connects accounts. */
  configured: boolean;
  /** Whether it was given that, but wrong. */
  mistyped: boolean;
}) {
  const { state, address, because, connectedBy, connectedAt, checkedAt, pausedUntil } = status;
  const connect = (label: string, outline = false) => (
    <ConnectDialog
      organisationId={organisationId}
      organisationName={organisationName}
      label={label}
      outline={outline}
    />
  );

  if (state === "none") {
    return (
      <div className="space-y-4 text-sm">
        <Heading
          icon={<CircleSlash aria-hidden />}
          title="No Gmail account connected"
          badge={<StatusBadge icon={CircleSlash}>Not connected</StatusBadge>}
        >
          Nothing is sent by email. People still see everything in CONFPAY, and you can pass on
          invitation links yourself.
        </Heading>
        {!configured ? (
          <Alert>
            {mistyped
              ? "The Google values on this site's server are incomplete or mistyped, so no account can be connected. Whoever runs the site has to enter the client ID and the client secret again."
              : "This site is not set up for Gmail yet, so no account can be connected. Whoever runs the site has to register it with Google first."}
          </Alert>
        ) : manages ? (
          <>
            {connect("Connect Gmail")}
            <p className="text-muted-foreground">
              Sending needs Google&apos;s own page: a typed address and a code prove whose mailbox
              it is, but do not let anyone send from it. To get notices yourself, use either way
              under{" "}
              <Link
                href="/app/employer/account#email"
                className="text-foreground underline underline-offset-4"
              >
                Account
              </Link>
              .
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">An owner or administrator can connect one.</p>
        )}
      </div>
    );
  }

  const broken = state === "broken" ? BROKEN[because ?? "revoked"] : null;
  return (
    <div className="space-y-5 text-sm">
      <Heading
        icon={broken ? <MailWarning aria-hidden /> : <MailCheck aria-hidden />}
        title={address ?? "A Gmail account is connected"}
        badge={
          broken ? (
            <StatusBadge tone="danger">Sending has stopped</StatusBadge>
          ) : pausedUntil ? (
            <StatusBadge tone="warning">Taking a break</StatusBadge>
          ) : (
            <StatusBadge tone="success">Connected</StatusBadge>
          )
        }
      >
        {connectedAt
          ? `Connected ${connectedBy ? `by ${connectedBy} ` : ""}on ${formatDateTime(connectedAt)}.`
          : null}
      </Heading>
      {broken ? (
        <Alert variant="danger">
          <p className="font-medium">{broken.title}</p>
          <p className="mt-0.5">{broken.body}</p>
        </Alert>
      ) : pausedUntil ? (
        <Alert>
          Google limits how much an account may send. Waiting emails go out after{" "}
          {formatDateTime(pausedUntil)}.
        </Alert>
      ) : null}
      {configured ? null : (
        <Alert>
          This site has lost its Google settings, so nothing can be sent. Whoever runs the site has
          to put them back.
        </Alert>
      )}
      <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-md border bg-border">
        {[
          { label: "Sent in 24 hours", value: String(status.sentToday) },
          { label: "Waiting", value: String(status.waiting) },
          {
            label: "Last checked",
            value: checkedAt ? checkedAt.slice(11, 16) + " UTC" : "Never",
          },
        ].map(({ label, value }) => (
          <div key={label} className="bg-surface px-3 py-2.5 sm:px-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {manages ? (
        <div className="flex flex-wrap gap-2">
          {configured ? (
            broken ? (
              connect("Connect again")
            ) : (
              <>
                <TestButton organisationId={organisationId} />
                <CheckButton organisationId={organisationId} />
                {connect("Use another account", true)}
              </>
            )
          ) : null}
          <DisconnectButton organisationId={organisationId} />
        </div>
      ) : null}
    </div>
  );
}

const Heading = ({
  icon,
  title,
  badge,
  children,
}: {
  icon: ReactNode;
  title: string;
  badge: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex items-start gap-3.5">
    <span className="flex size-10 shrink-0 items-center justify-center rounded-md border bg-raised [&_svg]:size-5">
      {icon}
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="min-w-0 font-semibold break-all">{title}</p>
        {badge}
      </div>
      <p className="mt-1 text-muted-foreground">{children}</p>
    </div>
  </div>
);
