"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { settle } from "./transitions";

const viewport = { once: true, margin: "0px 0px -80px" } as const;

/**
 * Brings a block in as it is scrolled to, once. For content below the first screen; above it, use
 * the `animate-enter` class, which does not wait for JavaScript.
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      // The root layout shows these without JavaScript.
      data-reveal
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewport}
      transition={{ ...settle, duration: 0.7, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
