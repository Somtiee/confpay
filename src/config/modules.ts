import {
  ArrowLeftRight,
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CircleUser,
  FileText,
  LayoutDashboard,
  LockKeyhole,
  type LucideIcon,
  ReceiptText,
  Sparkles,
  Users,
  WalletCards,
} from "lucide-react";
import type { Route } from "next";

export type AppModule = {
  href: Route;
  label: string;
  /** For the bottom bar, where `label` is too long. */
  shortLabel?: string;
  summary: string;
  icon: LucideIcon;
  /** Flip to "ready" when the module replaces its placeholder page. */
  status: "planned" | "ready";
};

/** Every signed-in area. The sidebars, page titles and features page all read from here. */
export const employerModules = {
  overview: {
    href: "/employer",
    label: "Overview",
    summary: "What is due, what needs approval and what was paid, across the organisation.",
    icon: LayoutDashboard,
    status: "planned",
  },
  workforce: {
    href: "/employer/workforce",
    label: "Workforce",
    summary: "Employees and contractors, their invitations and the wallets they are paid to.",
    icon: Users,
    status: "planned",
  },
  payroll: {
    href: "/employer/payroll",
    label: "Payroll",
    summary: "Prepare a pay run, have it approved and follow each payment to the end.",
    icon: WalletCards,
    status: "planned",
  },
  schedules: {
    href: "/employer/schedules",
    label: "Recurring schedules",
    summary: "Pay runs that prepare themselves on a cycle and wait for your approval.",
    icon: CalendarClock,
    status: "planned",
  },
  copilot: {
    href: "/employer/copilot",
    label: "AI Payout Copilot",
    shortLabel: "Copilot",
    summary: "Describe who to pay in plain language and get a draft to check and approve.",
    icon: Sparkles,
    status: "planned",
  },
  payments: {
    href: "/employer/payments",
    label: "Confidential Payments",
    summary: "Move funds into confidential tokens and pay amounts only the recipient can read.",
    icon: LockKeyhole,
    status: "planned",
  },
  transactions: {
    href: "/employer/transactions",
    label: "Transactions",
    summary: "Every on-chain transaction with its status and a link to the block explorer.",
    icon: ArrowLeftRight,
    status: "planned",
  },
  reports: {
    href: "/employer/reports",
    label: "Reports",
    summary: "Payroll cost over time, by team and by worker type.",
    icon: ChartColumn,
    status: "planned",
  },
  settings: {
    href: "/employer/settings",
    label: "Organisation settings",
    summary: "Organisation details, team roles and approval rules.",
    icon: Building2,
    status: "planned",
  },
} satisfies Record<string, AppModule>;

export const employeeModules = {
  overview: {
    href: "/employee",
    label: "Overview",
    summary: "Your last payment, your next one and anything that needs your attention.",
    icon: LayoutDashboard,
    status: "planned",
  },
  payments: {
    href: "/employee/payments",
    label: "My payments",
    shortLabel: "Payments",
    summary: "Payments you have received. Amounts decrypt in your browser with your wallet.",
    icon: WalletCards,
    status: "planned",
  },
  upcoming: {
    href: "/employee/upcoming",
    label: "Upcoming payments",
    shortLabel: "Upcoming",
    summary: "When you will next be paid, and for what.",
    icon: CalendarDays,
    status: "planned",
  },
  payslips: {
    href: "/employee/payslips",
    label: "Payslips",
    summary: "A payslip for every pay period, to read or download.",
    icon: FileText,
    status: "planned",
  },
  receipts: {
    href: "/employee/receipts",
    label: "Payment receipts",
    summary: "On-chain proof that a payment reached you.",
    icon: ReceiptText,
    status: "planned",
  },
} satisfies Record<string, AppModule>;

export const sharedModules = {
  notifications: {
    href: "/notifications",
    label: "Notifications",
    summary: "Approvals, payments and invitations that concern you.",
    icon: Bell,
    status: "planned",
  },
  account: {
    href: "/account",
    label: "Profile and wallet",
    summary: "Your details, sign-in settings and the wallet you use with CONFPAY.",
    icon: CircleUser,
    status: "planned",
  },
} satisfies Record<string, AppModule>;

export const modulesByWorkspace = {
  employer: Object.values(employerModules),
  employee: Object.values(employeeModules),
};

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
