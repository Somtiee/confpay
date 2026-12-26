import { Eye, EyeOff, FileLock2, type LucideIcon } from "lucide-react";
import { AnimatedCard } from "@/components/motion/animated-card";
import { cn } from "@/lib/utils";

const GROUPS: readonly {
  icon: LucideIcon;
  title: string;
  summary: string;
  tone: string;
  items: readonly string[];
}[] = [
  {
    icon: EyeOff,
    title: "Encrypted",
    summary: "On the blockchain, unreadable without permission",
    tone: "bg-success-soft text-success",
    items: ["What each payment is worth", "What a confidential balance holds"],
  },
  {
    icon: Eye,
    title: "Public",
    summary: "Anyone can look these up, for good",
    tone: "bg-warning-soft text-warning",
    items: [
      "The wallets that pay and are paid",
      "When a payment was made, and in which token",
      "What you deposit to fund payroll",
    ],
  },
  {
    icon: FileLock2,
    title: "Kept off the blockchain",
    summary: "In CONFPAY's database, for your payroll team",
    tone: "bg-accent-soft text-accent-text",
    items: ["Names, roles and who works where", "The salary figures you enter"],
  },
];

/** What encryption covers and what it does not, given equal room. */
export function VisibilitySplit() {
  return (
    <ul className="grid gap-4 lg:grid-cols-3">
      {GROUPS.map(({ icon: Icon, title, summary, tone, items }, index) => (
        <li key={title} className="flex">
          <AnimatedCard index={index} className="w-full p-6 sm:p-7">
            <span className={cn("flex size-11 items-center justify-center rounded-md", tone)}>
              <Icon aria-hidden className="size-5" />
            </span>
            <h3 className="mt-6 text-heading">{title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
            <ul className="mt-5 divide-y border-t">
              {items.map((item) => (
                <li key={item} className="py-3">
                  {item}
                </li>
              ))}
            </ul>
          </AnimatedCard>
        </li>
      ))}
    </ul>
  );
}
