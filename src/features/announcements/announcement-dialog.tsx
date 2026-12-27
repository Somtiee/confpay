"use client";

import { Megaphone } from "lucide-react";
import { type FormEvent, useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { controlStyles, Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import type { Reach } from "@/features/mail/queries";
import { submitAction } from "@/lib/submit-action";
import { cn } from "@/lib/utils";
import type { Audience } from "@/server/supabase/database.types";
import { postAnnouncement } from "./actions";
import { AUDIENCE_NAMES, AUDIENCES } from "./audience";
import { reachText } from "./reach-text";

/** Tells the people who are paid here something, or one group of them. */
export function AnnouncementDialog({
  organisationId,
  reach,
  emails,
}: {
  organisationId: string;
  /** How many each group has. Null while the database cannot tell groups apart. */
  reach: Reach | null;
  /** Whether this person can have it emailed as well. */
  emails: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [audience, setAudience] = useState<Audience>("everyone");
  const [byEmail, setByEmail] = useState(false);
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
          audience,
          byEmail,
        }),
      );
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (!result.ok) return;
      setOpen(false);
      setAudience("everyone");
      setByEmail(false);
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
        description="The people you choose can read it in their portal. Leave out anyone's pay."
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
          {reach ? (
            <>
              <NativeSelect
                label="For"
                placeholder="Choose"
                required
                value={audience}
                onChange={(event) => setAudience((event.target.value || "everyone") as Audience)}
                options={AUDIENCE_NAMES.map((value) => ({ value, label: AUDIENCES[value] }))}
              />
              {emails ? (
                <Switch
                  label="Send it by email as well"
                  checked={byEmail}
                  onCheckedChange={setByEmail}
                />
              ) : null}
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {reachText(reach, audience, byEmail)}
              </p>
            </>
          ) : null}
          <Button type="submit" variant="accent" className="w-full" disabled={busy}>
            {busy ? "Posting…" : byEmail ? "Post and send" : "Post it"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
