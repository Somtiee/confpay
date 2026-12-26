"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { markRead } from "./actions";

/** Leads to what a notification is about, and marks it as read on the way. */
export function UnreadLink({
  id,
  href,
  className,
  children,
}: {
  id: number;
  href: Route;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={className}
      onNavigate={() => {
        // Not worth stopping anyone for: it simply stays unread.
        void markRead([id]).catch(() => undefined);
      }}
    >
      {children}
    </Link>
  );
}
