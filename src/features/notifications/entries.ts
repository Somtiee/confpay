import {
  CalendarDays,
  FileText,
  KeyRound,
  LockKeyhole,
  type LucideIcon,
  Megaphone,
  ScrollText,
  UserCheck,
} from "lucide-react";
import type { Notification } from "@/components/product/notification-centre";
import type { Workspace } from "@/features/access/roles";
import { formatDateTime } from "@/lib/format-date";
import { tell } from "./describe";
import type { getNotifications } from "./queries";

const ICONS: Record<string, LucideIcon> = {
  announcement: Megaphone,
  payday: CalendarDays,
  payment: LockKeyhole,
  payslip: ScrollText,
  people: UserCheck,
  document: FileText,
  security: KeyRound,
};

export const toEntries = (
  rows: Awaited<ReturnType<typeof getNotifications>>["rows"],
  workspace: Workspace,
): Notification[] =>
  rows.map(({ id, kind, details, created_at, read_at }) => {
    const { title, body, href } = tell(kind, details, workspace);
    return {
      id: String(id),
      icon: ICONS[kind.split(".")[0]!] ?? UserCheck,
      title,
      body: [body, formatDateTime(created_at)].filter(Boolean).join(" · "),
      href,
      unread: read_at === null ? id : undefined,
    };
  });
