import { BadgeCheck, CircleAlert, CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { Card } from "@/components/ui/card";
import { DevelopmentNotice } from "@/components/workspace/development-notice";
import { employerModules } from "@/config/modules";
import { CopilotWorkspace } from "@/features/copilot/copilot-workspace";
import { getPayrollReadiness } from "@/features/payroll/readiness";
import { requireWorkspace } from "@/server/auth/session";

export const metadata: Metadata = { title: employerModules.copilot.label };

export default async function CopilotPage() {
  const { membership } = await requireWorkspace("employer");
  const { payees, checks } = await getPayrollReadiness(membership.organisationId);
  const ready = payees.filter(({ blocker }) => blocker === null).length;
  const facts = [
    {
      label: "People to pay",
      ok: payees.length > 0 && ready === payees.length,
      detail: payees.length === 0 ? "Nobody yet" : `${ready} of ${payees.length} can be paid now`,
      href: employerModules.workforce.href,
    },
    ...checks,
  ];

  return (
    <>
      <PageHeading title={employerModules.copilot.label}>
        It drafts, compares and questions. People approve and sign.
      </PageHeading>
      <DevelopmentNotice>
        No AI model is connected yet. The three examples are scripted and use invented people, not
        yours.
      </DevelopmentNotice>
      <Card className="overflow-hidden">
        <CopilotWorkspace
          rail={
            <section>
              <h2 className="font-sans text-sm font-semibold">Your organisation</h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-success">
                <BadgeCheck aria-hidden className="size-3.5" /> Checked by CONFPAY
              </p>
              <ul className="mt-3 divide-y rounded-md border bg-surface text-sm">
                {facts.map(({ label, ok, detail, href }) => (
                  <li key={label} className="flex gap-2.5 px-3.5 py-3">
                    {ok ? (
                      <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : (
                      <CircleAlert
                        aria-hidden
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block font-medium">{label}</span>
                      {href && !ok ? (
                        <Link
                          href={href}
                          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                        >
                          {detail}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">{detail}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          }
        />
      </Card>
    </>
  );
}
