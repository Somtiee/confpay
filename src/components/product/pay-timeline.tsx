import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type PayStep = { title: string; detail: string; done: boolean };

/** What has to happen before someone is paid, in their words. The first open step is the current one. */
export function PayTimeline({ steps }: { steps: readonly PayStep[] }) {
  const current = steps.findIndex(({ done }) => !done);
  return (
    <ol className="px-5 pt-2 pb-5">
      {steps.map(({ title, detail, done }, index) => (
        <li key={title} className="relative flex gap-4 pb-6 last:pb-0">
          {index < steps.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-8 bottom-1 left-3.5 w-px -translate-x-1/2 bg-border",
                done && "bg-success",
              )}
            />
          ) : null}
          <span
            aria-hidden
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-full border bg-surface text-xs font-semibold text-muted-foreground tabular-nums",
              done && "border-transparent bg-success-soft text-success",
              index === current &&
                "border-transparent bg-accent text-accent-foreground shadow-[0_0_0_5px_var(--glow)]",
            )}
          >
            {done ? <Check className="size-3.5" strokeWidth={2.5} /> : index + 1}
          </span>
          <span className="pt-0.5 text-sm">
            <span className="block font-semibold">
              {title}
              {done ? <span className="sr-only">, done</span> : null}
            </span>
            <span className="mt-0.5 block text-muted-foreground">{detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The road to a first payment, from what this person can know about it. */
export const firstPaymentSteps = (
  employer: string,
  walletChosen: boolean,
  paid: boolean,
): PayStep[] => [
  {
    title: "Choose where you are paid",
    detail: walletChosen ? "Your wallet is set." : "Pick a wallet and confirm it with a signature.",
    done: walletChosen,
  },
  {
    title: `${employer} prepares a payment`,
    detail: "The payroll team approves it and signs for it.",
    done: paid,
  },
  {
    title: "The payment arrives",
    detail: "The network records it, with the amount encrypted.",
    done: paid,
  },
  {
    title: "You open your amount",
    detail: "Your wallet signs a request, and only this device shows the number.",
    done: false,
  },
];
