"use client";

import { FileText, Landmark, LockKeyhole, UserCheck, WandSparkles } from "lucide-react";
import { motion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";

const STEPS = [
  {
    icon: Landmark,
    title: "Fund",
    body: "Turn a stablecoin into its confidential form. The deposit is public; what you pay from it is not.",
  },
  {
    icon: WandSparkles,
    title: "Prepare",
    body: "Pick people and amounts, let a schedule do it, or describe the payout to the copilot.",
  },
  {
    icon: UserCheck,
    title: "Approve",
    body: "People with the right role check the run. How many it takes is up to you.",
  },
  {
    icon: LockKeyhole,
    title: "Pay",
    body: "Amounts are encrypted on your device, then your treasury wallet signs.",
  },
  {
    icon: FileText,
    title: "Receive",
    body: "Each person opens their own amount with their own wallet.",
  },
];

/** The five steps of a pay run. The line fills as the page is scrolled past it. */
export function Steps() {
  const ref = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.6"] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 28 });

  return (
    <ol ref={ref} className="relative grid gap-y-9 lg:grid-cols-5 lg:gap-x-6">
      <span
        aria-hidden
        className="absolute top-0 bottom-0 left-6 w-px bg-border lg:top-6 lg:right-[18%] lg:bottom-auto lg:left-6 lg:h-px lg:w-auto"
      >
        <motion.span
          style={{ scaleY: progress }}
          className="absolute inset-0 origin-top bg-accent lg:hidden"
        />
        <motion.span
          style={{ scaleX: progress }}
          className="absolute inset-0 hidden origin-left bg-accent lg:block"
        />
      </span>
      {STEPS.map(({ icon: Icon, title, body }, index) => (
        <li key={title} className="relative flex gap-5 lg:block">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-md border bg-raised shadow-raised">
            <Icon aria-hidden className="size-5 text-accent-text" />
          </span>
          <div className="lg:mt-6 lg:pr-2">
            <h3 className="text-heading">
              <span className="text-muted-foreground tabular-nums">{index + 1}. </span>
              {title}
            </h3>
            <p className="mt-2 text-muted-foreground">{body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
