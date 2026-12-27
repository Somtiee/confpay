"use client";

import { MailOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { glide } from "@/components/motion/transitions";
import { Avatar } from "@/components/product/person";
import { EmptyState } from "@/components/ui/empty-state";
import { PageButtons, usePages } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { ROLE_DETAILS } from "@/features/access/roles";
import { EmailInvitationButton } from "@/features/mail/email-invitation";
import { progressText } from "@/features/mail/progress";
import type { Progress } from "@/features/mail/queries";
import { InviteAgainButton } from "@/features/workforce/invite-again";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { revokeInvitation } from "./actions";
import { CopyLink } from "./copy-link";
import type { InvitationRecord, InvitationState } from "./queries";

const STATES: Record<
  InvitationState,
  { label: string; tone: "progress" | "warning" | "success" | "neutral" }
> = {
  waiting: { label: "Waiting", tone: "neutral" },
  expired: { label: "Expired", tone: "warning" },
  accepted: { label: "Accepted", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
const VIEWS = [
  { value: "open", label: "Open", states: ["waiting", "expired"] },
  { value: "accepted", label: "Accepted", states: ["accepted"] },
  { value: "cancelled", label: "Cancelled", states: ["cancelled"] },
] as const;

/** Every invitation to be paid, and what became of it. */
export function InvitationBoard({
  invitations,
  links,
  organisationId,
  manages,
  emails,
  progress,
}: {
  invitations: readonly InvitationRecord[];
  links: Readonly<Record<string, string>>;
  organisationId: string;
  /** Whether the viewer may invite again and cancel. The server checks as well. */
  manages: boolean;
  /** Whether the viewer can have these emailed. */
  emails: boolean;
  /** How emails about them went. */
  progress: Readonly<Record<string, Progress>>;
}) {
  const [view, setView] = useState<(typeof VIEWS)[number]["value"]>("open");
  const inView = (value: string) =>
    invitations.filter(({ state }) =>
      VIEWS.some((option) => option.value === value && option.states.some((s) => s === state)),
    );
  const shown = inView(view);
  const { shown: visible, setPage, bar } = usePages(shown, 10);

  return (
    <div>
      <div className="border-b p-4 sm:p-5">
        <Tabs
          label="Which invitations"
          value={view}
          onValueChange={(next) => {
            setView(next);
            setPage(1);
          }}
          tabs={VIEWS.map(({ value, label }) => ({
            value,
            label: (
              <>
                {label}{" "}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {inView(value).length}
                </span>
              </>
            ),
          }))}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState compact icon={MailOpen} title="None here">
          <p>
            {view === "open"
              ? "Everyone you invited has answered."
              : "Invitations move here once that happens."}
          </p>
        </EmptyState>
      ) : (
        <div data-paged>
          <ul className="divide-y">
            <AnimatePresence initial={false} mode="popLayout">
              {visible.map((invitation) => {
                const { id, name, wallet, role, state, workerId, renewable } = invitation;
                const { createdAt, expiresAt } = invitation;
                const who = name ?? shortAddress(wallet);
                return (
                  <motion.li
                    key={id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={glide}
                    className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 text-sm sm:px-5"
                  >
                    <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
                      <Avatar name={who} />
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {workerId ? (
                            <Link
                              href={`/app/employer/workforce/${workerId}` as Route}
                              className="underline-offset-4 hover:underline"
                            >
                              {who}
                            </Link>
                          ) : (
                            who
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          <span className="font-mono" title={wallet}>
                            {shortAddress(wallet)}
                          </span>{" "}
                          · {ROLE_DETAILS[role].label} · invited {formatDate(createdAt)}
                        </p>
                        {progress[id] && state !== "accepted" ? (
                          <p className="text-xs text-muted-foreground">
                            {progressText(progress[id])}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={STATES[state].tone}>{STATES[state].label}</StatusBadge>
                      {state === "waiting" ? (
                        <span className="text-xs text-muted-foreground">
                          until {formatDate(expiresAt)}
                        </span>
                      ) : null}
                    </div>
                    {manages && state !== "accepted" ? (
                      <div className="flex flex-wrap items-center">
                        {state === "waiting" ? (
                          <CopyLink
                            link={links[id]!}
                            variant="ghost"
                            size="sm"
                            aria-label={`Copy link for ${who}`}
                          />
                        ) : null}
                        {state === "waiting" && emails ? (
                          <EmailInvitationButton
                            invitationId={id}
                            who={who}
                            address={invitation.email}
                          />
                        ) : null}
                        {workerId && renewable ? (
                          <InviteAgainButton
                            organisationId={organisationId}
                            workerId={workerId}
                            name={who}
                            onDone={() => setView("open")}
                          />
                        ) : null}
                        {state === "cancelled" ? null : (
                          <ActionButton
                            action={revokeInvitation.bind(null, id)}
                            pendingLabel="Cancelling…"
                            variant="ghost"
                            size="sm"
                            aria-label={`Cancel the invitation for ${who}`}
                          >
                            Cancel
                          </ActionButton>
                        )}
                      </div>
                    ) : null}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          <PageButtons {...bar} label="Pages of invitations" />
        </div>
      )}
    </div>
  );
}
