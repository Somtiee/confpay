"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { settle } from "./transitions";

/**
 * A panel that takes its turn. Give neighbours rising `index` values and they arrive one after
 * another. It waits to be scrolled to, so it costs nothing until then.
 */
export function AnimatedCard({
  index = 0,
  children,
  className,
  id,
}: {
  index?: number;
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      id={id}
      data-reveal
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ ...settle, delay: Math.min(index, 8) * 0.06 }}
      className={cn("panel", className)}
    >
      {children}
    </motion.div>
  );
}
