"use client";

import { ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { Avatar } from "@/components/product/person";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Membership } from "@/features/access/access";
import { ROLE_DETAILS } from "@/features/access/roles";
import { switchWorkspace } from "@/features/organisation/actions";
import { cn } from "@/lib/utils";

const keyOf = ({ organisationId, workspace }: Membership) => `${organisationId} ${workspace}`;

/** Names the current organisation and moves between all of the person's own workspaces. */
export function WorkspaceSwitcher({
  current,
  memberships,
  className,
}: {
  current: Membership;
  memberships: readonly Membership[];
  className?: string;
}) {
  const [pending, startTransition] = useTransition();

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
        <span className="sr-only">, switch workspace</span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-72">
        <DropdownMenuRadioGroup
          value={keyOf(current)}
          onValueChange={(value) => {
            const next = memberships.find((membership) => keyOf(membership) === value);
            if (next) {
              startTransition(() => switchWorkspace(next.organisationId, next.workspace));
            }
          }}
        >
          {memberships.map((membership) => (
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
        <DropdownMenuItem asChild className="mt-1 border-t">
          <Link href="/onboarding/organisation">
            <Plus aria-hidden /> Set up another organisation
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
