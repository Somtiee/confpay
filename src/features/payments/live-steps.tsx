"use client";

import { Blocks, ClipboardCheck, LockKeyhole, type LucideIcon, PenLine, Scale } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { LIVE, type Live } from "./use-payment-sender";

const STEPS: readonly { icon: LucideIcon; label: string; during: readonly Live[] }[] = [
  { icon: ClipboardCheck, label: "Check", during: ["unlocking", "funding", "starting"] },
  { icon: LockKeyhole, label: "Encrypt", during: ["encrypting"] },
  { icon: PenLine, label: "Sign", during: ["signing"] },
  { icon: Blocks, label: "Record", during: ["confirming"] },
  { icon: Scale, label: "Compare", during: ["checking"] },
];

/** What is happening right now. It moves when the wallet, Zama or the network has answered. */
export function LiveSteps({ step, name }: { step: Live; name: string }) {
  const at = STEPS.findIndex(({ during }) => during.includes(step));
  return (
    <div className="rounded-lg border border-accent/30 bg-accent-soft/60 p-4 sm:p-5">
      <p role="status" className="text-sm">
        <span className="block font-semibold">{name}</span>
        <span className="text-accent-text">{LIVE[step].label}</span>
      </p>
      <ol aria-hidden className="mt-4 grid grid-cols-5 gap-1.5">
        {STEPS.map(({ icon: Icon, label }, index) => (
          <li key={label} className="min-w-0">
            <span className="block h-1 overflow-hidden rounded-full bg-border">
              <motion.span
                className={cn(
                  "block h-full origin-left rounded-full bg-accent",
                  index === at && "motion-safe:animate-breathe",
                )}
                initial={false}
                animate={{ scaleX: index <= at ? 1 : 0 }}
                transition={{ duration: 0.45, ease: "easeOut" }}
              />
            </span>
            <span
              className={cn(
                "mt-2 flex items-center gap-1.5 text-xs transition-colors",
                index <= at ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              <Icon className="size-3.5 shrink-0 max-sm:hidden" />
              <span className="truncate">{label}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
