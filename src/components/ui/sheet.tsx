"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { overlayStyles } from "./dialog";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;

/** A drawer from the left edge. `heading` replaces the visible title when given. */
export function SheetContent({
  title,
  heading,
  className,
  children,
  ...props
}: ComponentProps<typeof Dialog.Content> & { title: string; heading?: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className={overlayStyles} />
      <Dialog.Content
        aria-describedby={undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-80 max-w-[86vw] flex-col gap-5 overflow-y-auto border-r bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-overlay data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in",
          className,
        )}
        {...props}
      >
        <div className="flex min-h-11 items-center justify-between pl-3">
          <Dialog.Title className={heading ? "sr-only" : "text-heading"}>{title}</Dialog.Title>
          {heading}
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
