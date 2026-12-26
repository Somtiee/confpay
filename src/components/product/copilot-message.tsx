"use client";

import { Info } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { settle } from "@/components/motion/transitions";
import { CopilotMark } from "./copilot-mark";

/**
 * One turn of the conversation. "app" is CONFPAY itself speaking, not the model, and looks it: the
 * copilot must never be able to pass for the application.
 */
export function CopilotMessage({
  from,
  working,
  children,
}: {
  from: "you" | "copilot" | "app";
  working?: boolean;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={settle}
      className={from === "you" ? "flex justify-end" : "flex gap-3"}
    >
      {from === "you" ? (
        <p className="max-w-[88%] rounded-lg rounded-br-xs bg-accent px-4 py-3 text-accent-foreground sm:max-w-[75%]">
          <span className="sr-only">You: </span>
          {children}
        </p>
      ) : from === "copilot" ? (
        <>
          <CopilotMark working={working} />
          <div className="min-w-0 flex-1 pt-1.5">
            <span className="sr-only">Copilot: </span>
            {children}
          </div>
        </>
      ) : (
        <div className="flex w-full gap-3 rounded-md border bg-subtle px-4 py-3 text-sm">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div>
            <span className="sr-only">CONFPAY: </span>
            {children}
          </div>
        </div>
      )}
    </motion.div>
  );
}

/** Text that arrives word by word. All of it is in the page at once, so nobody waits to read it. */
export function StreamedText({ children }: { children: string }) {
  return (
    <p className="leading-relaxed">
      {children.split(" ").map((word, index) => (
        <motion.span
          key={index}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25, delay: index * 0.028 }}
        >
          {word}{" "}
        </motion.span>
      ))}
    </p>
  );
}
