"use client";

import { FileUp } from "lucide-react";
import { type ReactNode, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { useToast } from "@/components/ui/toast";
import { submitAction } from "@/lib/submit-action";
import { useHydrated } from "@/lib/use-hydrated";
import { uploadDocument } from "./actions";
import { ACCEPTED_FILES, isAboutPay, MAX_FILE_BYTES } from "./schema";

type Kinds = readonly { value: string; label: string }[];

/** Adds a file, or a newer version of one that is there. */
export function UploadDialog({
  organisationId,
  workerId,
  kinds,
  replaces,
  audience,
  trigger,
}: {
  organisationId: string;
  workerId: string | null;
  kinds: Kinds;
  /** The document this file takes the place of. Its earlier versions are kept. */
  replaces?: { id: string; kind: string; title: string };
  /** Who else will see it. A name offers the choice to share it with them; a note states it. */
  audience: { person: string } | { note: string };
  trigger?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(replaces?.kind ?? kinds[0]!.value);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const ready = useHydrated();
  const toast = useToast();

  const send = (form: FormData) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return setProblem("Choose a file.");
    if (file.size > MAX_FILE_BYTES) return setProblem("Use a file of up to 4 MB.");
    startTransition(async () => {
      const result = await submitAction(uploadDocument(form));
      if (!result) return;
      if (!result.ok) return setProblem(result.message);
      setOpen(false);
      toast({ tone: "success", title: replaces ? "New version added" : "Document added" });
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setProblem(null);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm">
            <FileUp aria-hidden /> Add a document
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        title={replaces ? `New version of ${replaces.title}` : "Add a document"}
        description="PDF, PNG or JPEG, up to 4 MB. It is encrypted before it is stored."
      >
        <form
          method="post"
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            send(new FormData(event.currentTarget));
          }}
        >
          {problem ? (
            <Alert role="alert" variant="danger">
              {problem}
            </Alert>
          ) : null}
          <input type="hidden" name="organisationId" value={organisationId} />
          <input type="hidden" name="workerId" value={workerId ?? ""} />
          <input type="hidden" name="documentId" value={replaces?.id ?? ""} />
          <Field
            label="File"
            name="file"
            type="file"
            accept={ACCEPTED_FILES}
            className="py-2 file:mr-3 file:h-7 file:rounded-xs file:border-0 file:bg-muted file:px-3 file:text-sm file:font-medium"
          />
          {replaces ? (
            <>
              <input type="hidden" name="kind" value={replaces.kind} />
              <input type="hidden" name="title" value={replaces.title} />
            </>
          ) : (
            <>
              <Field label="Name" name="title" autoComplete="off" maxLength={120} required />
              <NativeSelect
                label="What is it?"
                name="kind"
                placeholder="Choose"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                options={kinds}
                required
              />
              {"person" in audience ? (
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    name="shared"
                    defaultChecked
                    className="mt-0.5 size-4 accent-accent"
                  />
                  <span>
                    <span className="block font-medium">Let {audience.person} open it</span>
                    <span className="block text-muted-foreground">
                      You can change this later. They are told when they can.
                    </span>
                  </span>
                </label>
              ) : null}
            </>
          )}
          <p className="text-sm text-muted-foreground">
            {"note" in audience
              ? audience.note
              : isAboutPay(kind)
                ? "Your colleagues can open it only if they may read pay."
                : "Everyone who manages your workforce can open it."}
          </p>
          <Button type="submit" variant="accent" className="w-full" disabled={!ready || busy}>
            {busy ? "Encrypting and storing…" : "Add"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
