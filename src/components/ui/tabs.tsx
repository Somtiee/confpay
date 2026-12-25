"use client";

import { motion } from "motion/react";
import { Tabs as Primitive } from "radix-ui";
import { type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/utils";

/** Tabs whose selection slides between triggers. Controlled when `value` is given. */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  defaultValue,
  onValueChange,
  children,
  className,
  listClassName,
}: {
  label: string;
  tabs: readonly { value: T; label: ReactNode }[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  children?: ReactNode;
  className?: string;
  listClassName?: string;
}) {
  const indicatorId = useId();
  const [internal, setInternal] = useState(defaultValue ?? tabs[0]!.value);
  const current = value ?? internal;

  return (
    <Primitive.Root
      value={current}
      onValueChange={(next) => {
        setInternal(next as T);
        onValueChange?.(next as T);
      }}
      className={className}
    >
      <Primitive.List
        aria-label={label}
        className={cn("inline-flex rounded-md bg-muted p-1", listClassName)}
      >
        {tabs.map((tab) => (
          <Primitive.Trigger
            key={tab.value}
            value={tab.value}
            className="relative h-10 flex-1 rounded-sm px-4 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-foreground"
          >
            {tab.value === current ? (
              <motion.span
                aria-hidden
                layoutId={indicatorId}
                transition={{ type: "spring", bounce: 0.12, duration: 0.45 }}
                className="absolute inset-0 rounded-sm border bg-raised shadow-card"
              />
            ) : null}
            <span className="relative">{tab.label}</span>
          </Primitive.Trigger>
        ))}
      </Primitive.List>
      {children}
    </Primitive.Root>
  );
}

export const TabsContent = Primitive.Content;
