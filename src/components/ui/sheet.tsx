"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { overlayStyles } from "./dialog";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;

const SIDES = {
  left: "inset-y-0 left-0 w-80 max-w-[86vw] border-r data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in",
  /** A side panel on wide screens; on phones it rises from the thumb's edge instead. */
  right:
    "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-xl border-t data-[state=closed]:animate-tray-out data-[state=open]:animate-tray-in sm:inset-y-0 sm:left-auto sm:max-h-none sm:w-md sm:rounded-none sm:border-t-0 sm:border-l sm:data-[state=closed]:animate-panel-out sm:data-[state=open]:animate-panel-in",
};

/** A drawer. `heading` replaces the visible title when given. */
export function SheetContent({
  title,
  heading,
  side = "left",
  className,
  children,
  ...props
}: ComponentProps<typeof Dialog.Content> & {
  title: string;
  heading?: ReactNode;
  side?: keyof typeof SIDES;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className={overlayStyles} />
      <Dialog.Content
        aria-describedby={undefined}
        className={cn(
          "fixed z-50 flex flex-col gap-5 overflow-y-auto bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-overlay",
          SIDES[side],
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
