"use client";

import { UserPlus } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { InviteForm } from "./invite-form";

export function InviteDialog({
  label,
  ...props
}: ComponentProps<typeof InviteForm> & { label: string }) {
  if (props.roles.length === 0) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="accent">
          <UserPlus aria-hidden /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={label}>
        <InviteForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
