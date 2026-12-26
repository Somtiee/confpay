"use client";

import { motion } from "motion/react";
import { Tabs as Primitive } from "radix-ui";
import { type ReactNode, useId, useState } from "react";
import { glide } from "@/components/motion/transitions";
import { cn } from "@/lib/utils";

/** Chooses what is shown beside it, with a selection that slides between the choices. Controlled when `value` is given. */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  defaultValue,
  onValueChange,
  className,
  listClassName,
}: {
  label: string;
  tabs: readonly { value: T; label: ReactNode }[];
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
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
        className={cn(
          "inline-flex max-w-full scrollbar-none overflow-x-auto rounded-md border bg-subtle p-1",
          listClassName,
        )}
      >
        {tabs.map((tab) => (
          <Primitive.Trigger
            key={tab.value}
            value={tab.value}
            // There is no panel for this to point at: what it filters is up to the caller.
            aria-controls={undefined}
            className="relative h-9.5 flex-1 rounded-sm px-4 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-foreground"
          >
            {tab.value === current ? (
              <motion.span
                aria-hidden
                layoutId={indicatorId}
                transition={glide}
                className="absolute inset-0 rounded-sm border bg-raised shadow-card"
              />
            ) : null}
            <span className="relative">{tab.label}</span>
          </Primitive.Trigger>
        ))}
      </Primitive.List>
    </Primitive.Root>
  );
}
