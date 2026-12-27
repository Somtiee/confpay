"use client";

import { Check, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { submitAction } from "@/lib/submit-action";
import type { MailboxPlace } from "@/server/google/places";
import { connectMailbox } from "./actions";

const ASKED = [
  {
    label: "Send email on your behalf",
    why: "To send this organisation's invitations and notices from your account.",
  },
  {
    label: "See your Google Account email address",
    why: "To show here which account is connected.",
  },
] as const;
const NEVER = [
  "Read, change or delete your email",
  "See your contacts, files or calendar",
  "See your Google password",
  "Sign anyone in, approve payroll or pay",
] as const;

/** Says what Google will ask and what it is for, and takes a yes, before anyone goes there. */
export function ConnectDialog({
  organisationId,
  organisationName,
  label,
  outline = false,
  from = "communication",
}: {
  organisationId: string;
  organisationName: string;
  label: string;
  outline?: boolean;
  /** The page to come back to. */
  from?: MailboxPlace;
}) {
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const agreeId = useId();
  const go = () =>
    start(async () => {
      const result = await submitAction(connectMailbox(organisationId, from));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (!result.ok) return;
      setLeaving(true);
      window.location.assign(result.data);
    });
  return (
    <Dialog
      onOpenChange={() => {
        setAgreed(false);
        setProblem(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={outline ? "outline" : "accent"}>{label}</Button>
      </DialogTrigger>
      <DialogContent
        title="Connect a Gmail account"
        description={`${organisationName} will send from this account. Use one that belongs to the organisation: every email also lands in its Sent folder.`}
        className="sm:max-w-lg"
      >
        <div className="space-y-5 text-sm">
          {problem ? (
            <Alert role="alert" variant="danger">
              {problem}
            </Alert>
          ) : null}
          <section>
            <h3 className="font-sans font-semibold">What Google will ask you to allow</h3>
            <ul className="mt-2 space-y-2.5">
              {ASKED.map(({ label: what, why }) => (
                <li key={what} className="flex gap-2.5">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>
                    <span className="block font-medium">{what}</span>
                    <span className="text-muted-foreground">{why}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="font-sans font-semibold">What CONFPAY cannot do with it</h3>
            <ul className="mt-2 grid gap-2 text-muted-foreground sm:grid-cols-2">
              {NEVER.map((what) => (
                <li key={what} className="flex gap-2.5">
                  <X aria-hidden className="mt-0.5 size-4 shrink-0" />
                  {what}
                </li>
              ))}
            </ul>
          </section>
          <p className="text-muted-foreground">
            Google gives CONFPAY a key for sending. It is encrypted on our server and used for this
            organisation only. Disconnect here, or in your Google Account, and sending stops.{" "}
            <a
              href="/privacy"
              target="_blank"
              className="text-foreground underline underline-offset-4"
            >
              Privacy
            </a>
          </p>
          <Alert>
            <p className="font-medium">Tick the box on Google&apos;s page</p>
            <p className="mt-0.5">
              Next to “Send email on your behalf” is a box that Google leaves empty. Without a tick
              there, nothing is connected.
            </p>
          </Alert>
          <label htmlFor={agreeId} className="flex cursor-pointer gap-3 rounded-md bg-muted p-4">
            <input
              id={agreeId}
              type="checkbox"
              checked={agreed}
              onChange={(event) => setAgreed(event.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-accent"
            />
            <span>
              I may decide this for the account, and {organisationName} may send email from it.
            </span>
          </label>
          <Button
            variant="accent"
            className="w-full"
            disabled={!agreed || pending || leaving}
            onClick={go}
          >
            {pending || leaving ? "Opening Google…" : "Continue to Google"}
          </Button>
          <p className="text-xs text-muted-foreground">
            If Google says that CONFPAY is not verified or that access is blocked, its review of
            this site is not finished, and only accounts the site&apos;s owner has listed can
            connect. Everything else in CONFPAY works without it.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
