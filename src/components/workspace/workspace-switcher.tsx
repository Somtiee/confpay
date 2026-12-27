"use client";

import { ChevronsUpDown, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useTransition } from "react";
import { Avatar } from "@/components/product/person";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Membership } from "@/features/access/access";
import { ROLE_DETAILS } from "@/features/access/roles";
import type { WaitingInvitation } from "@/features/invitations/preview";
import { switchWorkspace } from "@/features/organisation/actions";
import { cn } from "@/lib/utils";

const keyOf = ({ organisationId, workspace }: Membership) => `${organisationId} ${workspace}`;

const GROUPS = [
  { workspace: "employee", label: "Where you are paid" },
  { workspace: "employer", label: "Companies you run" },
] as const;

/**
 * Names the current organisation and moves between all of the person's own workspaces. One wallet
 * can be paid by several organisations and run others, so it is always there.
 */
export function WorkspaceSwitcher({
  current,
  memberships,
  invitations = [],
  className,
}: {
  current: Membership;
  memberships: readonly Membership[];
  /** From organisations they have not joined yet. */
  invitations?: readonly WaitingInvitation[];
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const choose = (value: string) => {
    const next = memberships.find((membership) => keyOf(membership) === value);
    if (next) startTransition(() => switchWorkspace(next.organisationId, next.workspace));
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        className={cn(
          "flex h-12 min-w-0 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors hover:bg-muted disabled:opacity-55",
          className,
        )}
      >
        <Avatar name={current.organisationName} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{current.organisationName}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {ROLE_DETAILS[current.role].label}
          </span>
        </span>
        <span className="sr-only">
          , switch workspace{invitations.length > 0 ? `, invitations: ${invitations.length}` : ""}
        </span>
        {invitations.length > 0 ? (
          <span aria-hidden className="size-2 shrink-0 rounded-full bg-accent" />
        ) : null}
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-(--radix-dropdown-menu-content-available-height) w-72 overflow-y-auto"
      >
        {GROUPS.map(({ workspace, label }) => {
          const own = memberships.filter((membership) => membership.workspace === workspace);
          return own.length > 0 ? (
            <DropdownMenuRadioGroup
              key={workspace}
              aria-label={label}
              value={keyOf(current)}
              onValueChange={choose}
            >
              <DropdownMenuLabel>{label}</DropdownMenuLabel>
              {own.map((membership) => (
                <DropdownMenuRadioItem key={keyOf(membership)} value={keyOf(membership)}>
                  <span className="min-w-0">
                    <span className="block truncate">{membership.organisationName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {ROLE_DETAILS[membership.role].label}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          ) : null;
        })}
        {invitations.length > 0 ? (
          <DropdownMenuGroup aria-label="Invitations">
            <DropdownMenuLabel>Invitations</DropdownMenuLabel>
            {invitations.map(({ id, organisationName, role }) => (
              <DropdownMenuItem key={id} asChild>
                <Link href={`/invite/${id}` as Route}>
                  <span className="min-w-0">
                    <span className="block truncate">{organisationName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {ROLE_DETAILS[role].label}
                    </span>
                  </span>
                  <span className="ml-auto font-medium text-accent-text">Join</span>
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ) : null}
        <DropdownMenuItem asChild className="mt-1 border-t">
          <Link href="/onboarding/organisation">
            <Plus aria-hidden /> Create a company
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
