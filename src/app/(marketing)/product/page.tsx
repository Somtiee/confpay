import type { Metadata } from "next";
import { ClosingCall } from "@/components/marketing/closing-call";
import { PageIntro } from "@/components/marketing/page-intro";
import { SectionHeading } from "@/components/marketing/section-heading";
import { AnimatedCard } from "@/components/motion/animated-card";
import { ProductShowcase } from "@/components/showcase/product-showcase";
import { StatusBadge } from "@/components/ui/status-badge";
import { type AppModule, employeeModules, employerModules } from "@/config/modules";

export const metadata: Metadata = {
  title: "Product",
  description: "The employer workspace, the AI Payout Copilot and the employee portal.",
};

export default function ProductPage() {
  return (
    <>
      <PageIntro title="One place to run payroll. Another to receive it.">
        An employer workspace and an employee portal on one confidential payment system. Try both
        below: the company is invented, the interface is not.
      </PageIntro>

      <div className="container-page">
        <ProductShowcase />
      </div>

      <section className="container-page pt-section">
        <SectionHeading lead="What you can use today," title="and what is on its way">
          CONFPAY is in development. This list is the same one the app itself is built from.
        </SectionHeading>
        <Modules title="Employer workspace" modules={Object.values(employerModules)} />
        <Modules title="Employee portal" modules={Object.values(employeeModules)} />
      </section>

      <ClosingCall
        title="Set up your organisation"
        secondary={{ href: "/how-it-works", label: "See how a pay run works" }}
      >
        Wallet sign-in, invitations and approval rules work today, on testnet.
      </ClosingCall>
    </>
  );
}

function Modules({ title, modules }: { title: string; modules: readonly AppModule[] }) {
  return (
    <div className="mt-14">
      <h3 className="text-heading">{title}</h3>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {modules.map(({ href, label, summary, status, icon: Icon }, index) => (
          <li key={href} className="flex">
            <AnimatedCard index={index % 3} className="w-full p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex size-10 items-center justify-center rounded-sm bg-muted">
                  <Icon aria-hidden className="size-5" />
                </span>
                {status === "ready" ? (
                  <StatusBadge tone="success">Available</StatusBadge>
                ) : (
                  <StatusBadge>In development</StatusBadge>
                )}
              </div>
              <h4 className="mt-4 font-semibold">{label}</h4>
              <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
            </AnimatedCard>
          </li>
        ))}
      </ul>
    </div>
  );
}
