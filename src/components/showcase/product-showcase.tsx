"use client";

import {
  ArrowLeftRight,
  CalendarClock,
  LayoutDashboard,
  type LucideIcon,
  Sparkles,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import { Tabs as Primitive } from "radix-ui";
import { type ReactNode, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { SampleTag } from "@/components/product/sample-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type * as Scenes from "./scenes";

const loading = () => (
  <div className="space-y-4 p-5 sm:p-6">
    <Skeleton className="h-10 w-56" />
    <Skeleton className="h-72" />
  </div>
);
// Charts, calendars and the studio are only fetched when someone gets to them.
const scene = (name: keyof typeof Scenes) =>
  dynamic(() => import("./scenes").then((module) => module[name]), { loading });
const DashboardScene = scene("DashboardScene");
const WorkforceScene = scene("WorkforceScene");
const StudioScene = scene("StudioScene");
const TransactionsScene = scene("TransactionsScene");
const PortalScene = scene("PortalScene");
const SchedulePlanner = dynamic(
  () => import("@/features/payroll/schedule-planner").then((module) => module.SchedulePlanner),
  { loading },
);
const CopilotWorkspace = dynamic(
  () => import("@/features/copilot/copilot-workspace").then((module) => module.CopilotWorkspace),
  { loading },
);

const SCENES: readonly {
  value: string;
  label: string;
  icon: LucideIcon;
  caption: string;
  render: () => ReactNode;
}[] = [
  {
    value: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    caption: "Switch between your team and everyone else to see what encryption changes.",
    render: () => <DashboardScene />,
  },
  {
    value: "workforce",
    label: "Workforce",
    icon: Users,
    caption: "Search, filter, or select several people at once.",
    render: () => <WorkforceScene />,
  },
  {
    value: "studio",
    label: "Payroll Studio",
    icon: WalletCards,
    caption: "Choose people, change an amount, then approve the run.",
    render: () => <StudioScene />,
  },
  {
    value: "schedules",
    label: "Schedules",
    icon: CalendarClock,
    caption: "Pick a cycle and watch the pay dates fall into place.",
    render: () => (
      <SchedulePlanner
        today="2026-12-28"
        initial={{ cadence: "monthly", first: "2026-12-31", everyDays: 10, avoidWeekends: true }}
      />
    ),
  },
  {
    value: "copilot",
    label: "Copilot",
    icon: Sparkles,
    caption: "Start an example. The answers are scripted; the comparison is worked out.",
    render: () => <CopilotWorkspace />,
  },
  {
    value: "transactions",
    label: "Transactions",
    icon: ArrowLeftRight,
    caption: "Open one that needs attention to see why, and what to do.",
    render: () => <TransactionsScene />,
  },
  {
    value: "portal",
    label: "Employee portal",
    icon: UserRound,
    caption: "The other side: one person, and only their own pay.",
    render: () => <PortalScene />,
  },
];

/** The whole product in one window, to click through before connecting anything. */
export function ProductShowcase({ initial = "dashboard" }: { initial?: string }) {
  const [current, setCurrent] = useState(initial);
  const { caption } = SCENES.find(({ value }) => value === current)!;

  return (
    <Primitive.Root value={current} onValueChange={setCurrent} orientation="vertical">
      <div className="overflow-hidden rounded-xl border sample-edge bg-background shadow-overlay">
        <div className="flex min-h-13 flex-wrap items-center gap-x-4 gap-y-2 border-b bg-subtle px-4 py-2.5 sm:px-5">
          <p className="mr-auto text-sm text-muted-foreground">{caption}</p>
          <SampleTag>Demonstration with sample data</SampleTag>
        </div>
        <div className="lg:grid lg:grid-cols-[13.5rem_1fr]">
          <Primitive.List
            aria-label="Parts of the product"
            className="flex scrollbar-none gap-1 overflow-x-auto border-b bg-subtle p-2 lg:flex-col lg:border-r lg:border-b-0 lg:p-3"
          >
            {SCENES.map(({ value, label, icon: Icon }) => (
              <Primitive.Trigger
                key={value}
                value={value}
                className="relative flex h-11 shrink-0 items-center gap-3 rounded-sm px-3.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground data-[state=active]:font-medium data-[state=active]:text-foreground"
              >
                {value === current ? (
                  <motion.span
                    aria-hidden
                    layoutId="showcase-tab"
                    transition={glide}
                    className="absolute inset-0 rounded-sm border bg-raised shadow-card"
                  />
                ) : null}
                <Icon
                  aria-hidden
                  className={cn("relative size-4", value === current && "text-accent-text")}
                />
                <span className="relative">{label}</span>
              </Primitive.Trigger>
            ))}
          </Primitive.List>
          {SCENES.map(({ value, render }) => (
            <Primitive.Content key={value} value={value} className="min-w-0 outline-offset-[-3px]">
              {/* Tall enough for most scenes, so changing scene does not move the page. */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={settle}
                className="min-h-120 lg:min-h-152"
              >
                {render()}
              </motion.div>
            </Primitive.Content>
          ))}
        </div>
      </div>
    </Primitive.Root>
  );
}
