"use client";

import { ChevronDown, LayoutDashboard, LogOut, Wallet } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/features/auth/actions";
import type { Visitor } from "@/features/visitor/visitor";
import { shortAddress } from "@/lib/address";

/** Where "Open dashboard" would lead someone who belongs to no organisation yet. */
export const openLabel = ({ organisation }: Visitor) =>
  organisation ? "Open dashboard" : "Finish setting up";

/** The signed-in wallet on the public pages: who it is, the way back in, and the way out. */
export function VisitorMenu({ visitor }: { visitor: Visitor }) {
  const [leaving, startLeaving] = useTransition();
  const { wallet, name, organisation } = visitor;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={leaving}
          aria-label={`Signed in with ${shortAddress(wallet)}`}
        >
          <span className="relative">
            <Wallet aria-hidden />
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-success ring-2 ring-surface"
            />
          </span>
          <span className="font-mono max-sm:sr-only">{shortAddress(wallet)}</span>
          <ChevronDown aria-hidden className="max-sm:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="border-b px-3 pt-2 pb-3">
          <p className="truncate text-sm font-medium">{name ?? "Signed in"}</p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {organisation ?? "No organisation yet"}
          </p>
        </div>
        <DropdownMenuItem asChild className="mt-1">
          <Link href="/app">
            <LayoutDashboard aria-hidden /> {openLabel(visitor)}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => startLeaving(() => signOut())}>
          <LogOut aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
