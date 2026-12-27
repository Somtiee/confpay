"use client";

import { Megaphone } from "lucide-react";
import { type FormEvent, useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { controlStyles, Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { submitAction } from "@/lib/submit-action";
import { cn } from "@/lib/utils";
import { postAnnouncement } from "./actions";

/** Tells everyone who is paid here something. */
export function AnnouncementDialog({ organisationId }: { organisationId: string }) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const toast = useToast();
  const bodyId = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await submitAction(
        postAnnouncement(organisationId, {
          title: String(form.get("title") ?? ""),
          body: String(form.get("body") ?? ""),
        }),
      );
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (!result.ok) return;
      setOpen(false);
      toast({ tone: "success", title: "Your announcement was posted" });
    });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Megaphone aria-hidden /> Post an announcement
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Post an announcement"
        description="Every employee and contractor here can read it. Leave out anyone's pay."
      >
        <form onSubmit={submit} className="space-y-4">
          {problem ? (
            <Alert role="alert" variant="danger">
              {problem}
            </Alert>
          ) : null}
          <Field label="Title" name="title" required maxLength={120} autoComplete="off" />
          <div className="space-y-1.5">
            <label htmlFor={bodyId} className="block text-sm font-medium">
              Message
            </label>
            <textarea
              id={bodyId}
              name="body"
              required
              maxLength={2000}
              rows={5}
              className={cn(controlStyles, "h-auto resize-y py-2.5")}
            />
          </div>
          <Button type="submit" variant="accent" className="w-full" disabled={busy}>
            {busy ? "Posting…" : "Post it"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
