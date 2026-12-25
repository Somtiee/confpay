"use client";

import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export const overlayStyles =
  "fixed inset-0 z-50 bg-black/45 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in";

/** Centred on larger screens, a sheet that rises from the thumb's edge on phones. */
export function DialogContent({
  title,
  description,
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.Content> & { title: string; description?: ReactNode }) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay
        className={cn(overlayStyles, "grid items-end overflow-y-auto sm:place-items-center sm:p-6")}
      >
        <Primitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "relative w-full rounded-t-xl border bg-raised p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-overlay data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in sm:max-w-md sm:rounded-xl",
            className,
          )}
          {...props}
        >
          <Primitive.Title className="pr-10 text-heading">{title}</Primitive.Title>
          {description ? (
            <Primitive.Description className="mt-2 text-sm text-muted-foreground">
              {description}
            </Primitive.Description>
          ) : null}
          <div className="mt-6">{children}</div>
          <Primitive.Close asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close"
              className="absolute top-3.5 right-3.5"
            >
              <X aria-hidden />
            </Button>
          </Primitive.Close>
        </Primitive.Content>
      </Primitive.Overlay>
    </Primitive.Portal>
  );
}
