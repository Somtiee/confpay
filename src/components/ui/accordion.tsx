"use client";

import { Plus } from "lucide-react";
import { Accordion as Primitive } from "radix-ui";
import type { ReactNode } from "react";

/** Questions that open one at a time. */
export function Accordion({
  items,
}: {
  items: readonly { question: string; answer: ReactNode }[];
}) {
  return (
    <Primitive.Root type="single" collapsible className="divide-y border-y">
      {items.map(({ question, answer }) => (
        <Primitive.Item key={question} value={question}>
          <Primitive.Header className="font-sans">
            <Primitive.Trigger className="group flex min-h-16 w-full items-center justify-between gap-6 py-4 text-left text-lead font-medium transition-colors hover:text-accent-text">
              {question}
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-surface transition-[rotate,background-color,color] duration-300 ease-out-soft group-data-[state=open]:rotate-45 group-data-[state=open]:border-transparent group-data-[state=open]:bg-accent group-data-[state=open]:text-accent-foreground">
                <Plus aria-hidden className="size-4" />
              </span>
            </Primitive.Trigger>
          </Primitive.Header>
          <Primitive.Content className="overflow-hidden data-[state=closed]:animate-fold data-[state=open]:animate-unfold">
            <div className="max-w-prose pr-12 pb-6 text-muted-foreground">{answer}</div>
          </Primitive.Content>
        </Primitive.Item>
      ))}
    </Primitive.Root>
  );
}
