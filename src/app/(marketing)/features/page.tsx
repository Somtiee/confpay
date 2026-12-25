import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { modulesByWorkspace } from "@/config/modules";

export const metadata: Metadata = { title: "Features" };

const groups = [
  { title: "Employer workspace", modules: modulesByWorkspace.employer },
  { title: "Employee portal", modules: modulesByWorkspace.employee },
];

export default function FeaturesPage() {
  return (
    <div className="py-10 lg:py-16">
      <h1 className="text-4xl">Features</h1>
      <p className="mt-4 max-w-prose text-muted-foreground">
        CONFPAY is under construction. Anything marked planned is not available yet.
      </p>
      {groups.map(({ title, modules }) => (
        <section key={title} className="mt-12">
          <h2 className="text-xl">{title}</h2>
          <dl className="mt-4 divide-y border-y">
            {modules.map(({ href, label, summary, status }) => (
              <div key={href} className="grid gap-1 py-4 sm:grid-cols-[16rem_1fr] sm:gap-6">
                <dt className="flex items-center gap-2 self-start font-medium">
                  {label}
                  {status === "planned" ? <Badge>Planned</Badge> : null}
                </dt>
                <dd className="text-muted-foreground">{summary}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
