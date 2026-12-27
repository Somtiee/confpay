"use client";

import { BadgeCheck, FilePenLine, Lightbulb } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { settle } from "@/components/motion/transitions";
import { cn } from "@/lib/utils";

const SOURCES = {
  /** The model's words. Dotted edge: open to question. */
  suggestion: { icon: Lightbulb, label: "Copilot suggestion" },
  /** Something that will only exist once a person says yes. */
  proposal: { icon: FilePenLine, label: "Proposal, not saved" },
  /** Worked out or looked up by CONFPAY's own code. Solid edge. */
  verified: { icon: BadgeCheck, label: "Checked by CONFPAY" },
};

/** A structured answer. Every one says whether the model or the application stands behind it. */
export function CopilotActionCard({
  source,
  title,
  label: ownLabel,
  index = 0,
  footer,
  children,
  className,
}: {
  source: keyof typeof SOURCES;
  title: string;
  /** When there is more to say than what the source says about itself. */
  label?: string;
  index?: number;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, label } = SOURCES[source];
  const verified = source === "verified";
  return (
    <motion.section
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ ...settle, delay: index * 0.14 }}
      className={cn(
        "min-w-0 overflow-hidden rounded-md border bg-surface text-sm",
        verified ? "shadow-card" : "border-dotted border-accent/70",
        className,
      )}
    >
      <header
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5",
          verified ? "border-b bg-subtle" : "bg-accent-soft",
        )}
      >
        <h3 className="font-sans font-semibold">{title}</h3>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 text-xs font-medium",
            verified ? "text-success" : "text-accent-text",
          )}
        >
          <Icon aria-hidden className="size-3.5" />
          {ownLabel ?? label}
        </span>
      </header>
      {children}
      {footer ? <footer className="border-t p-3">{footer}</footer> : null}
    </motion.section>
  );
}
