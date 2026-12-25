import { CalendarClock, CircleCheck, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClosingCall } from "@/components/marketing/closing-call";
import { CopilotDemo } from "@/components/marketing/copilot-demo";
import { PageIntro } from "@/components/marketing/page-intro";
import { PayRunDemo } from "@/components/marketing/pay-run-demo";
import { PayrollChart } from "@/components/marketing/payroll-chart";
import { PayslipDemo } from "@/components/marketing/payslip-demo";
import { PreviewFrame } from "@/components/marketing/preview-frame";
import { Reveal } from "@/components/motion/reveal";
import { NotificationItem } from "@/components/product/notification-item";
import { Badge } from "@/components/ui/badge";
import { type AppModule, employeeModules, employerModules, sharedModules } from "@/config/modules";

export const metadata: Metadata = {
  title: "Product",
  description: "The employer workspace, the AI Payout Copilot and the employee portal.",
};

export default function ProductPage() {
  return (
    <>
      <PageIntro title="One place to run payroll. Another to receive it.">
        An employer workspace and an employee portal, sharing one confidential payment system.
        CONFPAY is in development: anything marked planned is not available yet.
      </PageIntro>

      <div className="container-page space-y-section pb-section">
        <Area
          title="Prepare and approve"
          modules={[
            employerModules.workforce,
            employerModules.payroll,
            employerModules.schedules,
            employerModules.payments,
          ]}
        >
          <PayRunDemo />
        </Area>
        <Area title="Draft with the copilot" modules={[employerModules.copilot]}>
          <CopilotDemo />
        </Area>
        <Area
          title="Keep track"
          modules={[
            employerModules.overview,
            employerModules.transactions,
            employerModules.reports,
            employerModules.settings,
            sharedModules.notifications,
          ]}
        >
          <div className="space-y-6">
            <PreviewFrame className="p-5 sm:p-6">
              <PayrollChart />
            </PreviewFrame>
            <PreviewFrame>
              <ul className="divide-y">
                <NotificationItem
                  unread
                  icon={CalendarClock}
                  title="January pay run is ready to review"
                  time="09:00"
                >
                  Prepared by your monthly schedule.
                </NotificationItem>
                <NotificationItem
                  icon={CircleCheck}
                  title="December pay run finished"
                  time="31 Dec"
                >
                  All 4 payments arrived in full.
                </NotificationItem>
                <NotificationItem icon={UserPlus} title="Priya Nair joined" time="1 Dec">
                  They accepted your invitation and added a wallet.
                </NotificationItem>
              </ul>
            </PreviewFrame>
          </div>
        </Area>
        <Area
          title="The employee portal"
          modules={[...Object.values(employeeModules), sharedModules.account]}
        >
          <PayslipDemo />
        </Area>
      </div>

      <ClosingCall title="Set up your organisation">
        Accounts and organisations work today, on testnet.
      </ClosingCall>
    </>
  );
}

function Area({
  title,
  modules,
  children,
}: {
  title: string;
  modules: readonly AppModule[];
  children: ReactNode;
}) {
  return (
    <section className="border-t pt-10 lg:pt-12">
      <h2 className="text-title">{title}</h2>
      <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-12 lg:items-start">
        <ul className="space-y-7 lg:sticky lg:top-28 lg:col-span-5">
          {modules.map(({ href, label, summary, status, icon: Icon }) => (
            <li key={href} className="grid grid-cols-[1.25rem_1fr] gap-x-4">
              <Icon aria-hidden className="mt-1 size-5 text-muted-foreground" />
              <div>
                <h3 className="flex flex-wrap items-center gap-2 font-sans font-medium">
                  {label}
                  {status === "planned" ? <Badge>Planned</Badge> : null}
                </h3>
                <p className="mt-1 max-w-prose text-muted-foreground">{summary}</p>
              </div>
            </li>
          ))}
        </ul>
        <Reveal className="min-w-0 lg:col-span-7">{children}</Reveal>
      </div>
    </section>
  );
}
