import {
  ArrowLeftRight,
  Bell,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CircleUser,
  FileText,
  FolderLock,
  LayoutDashboard,
  LockKeyhole,
  type LucideIcon,
  ReceiptText,
  Sparkles,
  Users,
  WalletCards,
} from "lucide-react";
import type { Route } from "next";
import type { Workspace } from "@/features/access/roles";

export type AppModule = {
  href: Route;
  label: string;
  /** For the bottom bar, where `label` is too long. */
  shortLabel?: string;
  summary: string;
  icon: LucideIcon;
  /** "planned" shows a working preview. Flip it once the module does its real job. */
  status: "planned" | "ready";
};

/** Every signed-in area. The navigation, page titles and product page all read from here. */
export const employerModules = {
  overview: {
    href: "/app/employer/overview",
    label: "Overview",
    summary: "Your organisation at a glance: people, set-up and what needs attention.",
    icon: LayoutDashboard,
    status: "ready",
  },
  workforce: {
    href: "/app/employer/workforce",
    label: "Workforce",
    summary: "Employees and contractors: their records, invitations, documents and pay wallets.",
    icon: Users,
    status: "ready",
  },
  payroll: {
    href: "/app/employer/payroll",
    label: "Payroll",
    summary: "Prepare a pay run, have it approved and follow each payment to the end.",
    icon: WalletCards,
    status: "planned",
  },
  schedules: {
    href: "/app/employer/schedules",
    label: "Recurring schedules",
    summary: "Pay runs that prepare themselves on a cycle and wait for your approval.",
    icon: CalendarClock,
    status: "planned",
  },
  copilot: {
    href: "/app/employer/copilot",
    label: "AI Payout Copilot",
    shortLabel: "Copilot",
    summary: "Describe who to pay in plain language and get a draft to check and approve.",
    icon: Sparkles,
    status: "planned",
  },
  payments: {
    href: "/app/employer/payments",
    label: "Confidential Payments",
    summary: "Move funds into confidential tokens and pay amounts the public cannot read.",
    icon: LockKeyhole,
    status: "ready",
  },
  transactions: {
    href: "/app/employer/transactions",
    label: "Transactions",
    summary: "Every on-chain transaction with its status and a link to the block explorer.",
    icon: ArrowLeftRight,
    status: "ready",
  },
  reports: {
    href: "/app/employer/reports",
    label: "Reports",
    summary: "Payroll cost over time, by team and by worker type.",
    icon: ChartColumn,
    status: "planned",
  },
  notifications: {
    href: "/app/employer/notifications",
    label: "Notifications",
    summary: "What needs you, and what has changed in your organisation.",
    icon: Bell,
    status: "ready",
  },
  settings: {
    href: "/app/employer/settings",
    label: "Organisation settings",
    summary:
      "Organisation details, team roles, the treasury, payment approvals and an activity log.",
    icon: Building2,
    status: "ready",
  },
  account: {
    href: "/app/employer/account",
    label: "Your account",
    summary: "Your name, sign-in wallets, optional email and signed-in devices.",
    icon: CircleUser,
    status: "ready",
  },
} satisfies Record<string, AppModule>;

export const employeeModules = {
  overview: {
    href: "/app/employee/overview",
    label: "Overview",
    summary: "Your last payment, your next one and anything that needs your attention.",
    icon: LayoutDashboard,
    status: "ready",
  },
  payments: {
    href: "/app/employee/payments",
    label: "My payments",
    shortLabel: "Payments",
    summary: "Payments you have received. Amounts decrypt in your browser with your wallet.",
    icon: WalletCards,
    status: "ready",
  },
  upcoming: {
    href: "/app/employee/upcoming",
    label: "Upcoming payments",
    shortLabel: "Upcoming",
    summary: "When you will next be paid, and for what.",
    icon: CalendarDays,
    status: "planned",
  },
  payslips: {
    href: "/app/employee/payslips",
    label: "Payslips",
    summary: "The payslips your employer shared with you, to download.",
    icon: FileText,
    status: "ready",
  },
  receipts: {
    href: "/app/employee/receipts",
    label: "Payment receipts",
    shortLabel: "Receipts",
    summary: "On-chain proof that a payment reached you.",
    icon: ReceiptText,
    status: "ready",
  },
  employment: {
    href: "/app/employee/employment",
    label: "My employment",
    shortLabel: "Employment",
    summary: "What your employer has on record about your work, and where you are paid.",
    icon: BriefcaseBusiness,
    status: "ready",
  },
  documents: {
    href: "/app/employee/documents",
    label: "Documents",
    summary: "Contracts and forms, from your employer and from you.",
    icon: FolderLock,
    status: "ready",
  },
  notifications: {
    href: "/app/employee/notifications",
    label: "Notifications",
    summary: "What you still have to do, and what has happened.",
    icon: Bell,
    status: "ready",
  },
  settings: {
    href: "/app/employee/settings",
    label: "Profile and wallet",
    shortLabel: "Settings",
    summary: "Your details, your wallets and where you are paid.",
    icon: CircleUser,
    status: "ready",
  },
} satisfies Record<string, AppModule>;

type NavigationGroup = { title: string; modules: AppModule[] };

/** Navigation, grouped by what someone came to do. */
export const navigation = {
  employer: [
    {
      title: "Run payroll",
      modules: [
        employerModules.overview,
        employerModules.workforce,
        employerModules.payroll,
        employerModules.schedules,
        employerModules.copilot,
      ],
    },
    {
      title: "Follow the money",
      modules: [employerModules.payments, employerModules.transactions, employerModules.reports],
    },
    {
      title: "Manage",
      modules: [employerModules.notifications, employerModules.settings, employerModules.account],
    },
  ],
  employee: [
    {
      title: "Your pay",
      modules: [
        employeeModules.overview,
        employeeModules.payments,
        employeeModules.upcoming,
        employeeModules.payslips,
        employeeModules.receipts,
      ],
    },
    {
      title: "You",
      modules: [
        employeeModules.employment,
        employeeModules.documents,
        employeeModules.notifications,
        employeeModules.settings,
      ],
    },
  ],
} satisfies Record<Workspace, NavigationGroup[]>;

export const isActive = (pathname: string, { href }: AppModule) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** The bottom bar on phones: the few places people go daily. Everything else is behind "More". */
export const bottomNavigation = {
  employer: [
    employerModules.overview,
    employerModules.payroll,
    employerModules.copilot,
    employerModules.workforce,
  ],
  employee: [
    employeeModules.overview,
    employeeModules.payments,
    employeeModules.upcoming,
    employeeModules.payslips,
  ],
};
