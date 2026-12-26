"use client";

import { Download, FileText, History, RefreshCw, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { deleteDocument, shareDocument } from "./actions";
import type { DocumentRecord } from "./queries";
import { documentLabel } from "./schema";
import { UploadDialog } from "./upload-dialog";

const size = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const fileHref = (version: string) => `/app/documents/${version}`;

export type ListedDocument = DocumentRecord & {
  /** What the viewer may do with it. The server decides again. */
  manages: boolean;
};

/** Files, each downloadable, with its earlier versions behind it. */
export function DocumentList({
  documents,
  organisationId,
  showPerson = false,
}: {
  documents: readonly ListedDocument[];
  organisationId: string;
  showPerson?: boolean;
}) {
  return (
    <ul className="divide-y">
      {documents.map((document) => {
        const { id, title, kind, person, versions } = document;
        const latest = versions[0];
        if (!latest) return null;
        return (
          <li key={id} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-muted">
              <FileText aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {documentLabel(kind)}
                {showPerson && person ? (
                  <>
                    {" for "}
                    <Link
                      href={`/app/employer/workforce/${person.id}` as Route}
                      className="underline underline-offset-4 hover:text-foreground"
                    >
                      {person.name}
                    </Link>
                  </>
                ) : null}
                {" · "}
                {formatDate(latest.at)} · {size(latest.bytes)}
              </p>
            </div>
            {document.manages || versions.length > 1 ? (
              <DocumentDialog document={document} organisationId={organisationId} />
            ) : null}
            <Button asChild variant="ghost" size="icon">
              <a href={fileHref(latest.id)} download aria-label={`Download ${title}`}>
                <Download aria-hidden />
              </a>
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

function DocumentDialog({
  document: { id, title, kind, shared, person, versions, manages },
  organisationId,
}: {
  document: ListedDocument;
  organisationId: string;
}) {
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(shared);
  const [deleting, setDeleting] = useState(false);
  const [, startTransition] = useTransition();
  const toast = useToast();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setDeleting(false);
        setVisible(shared);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Details of ${title}`}>
          <History aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={documentLabel(kind)}>
        {manages && person?.name ? (
          <div className="mb-5 border-b pb-5">
            <Switch
              label={`${person.name} can open it`}
              checked={visible}
              onCheckedChange={(next) => {
                setVisible(next);
                startTransition(async () => {
                  const result = await submitAction(shareDocument(id, next));
                  if (result?.ok) return;
                  setVisible(!next);
                  if (result) toast({ tone: "danger", title: result.message });
                });
              }}
            />
          </div>
        ) : null}
        <h3 className="font-sans text-xs font-semibold text-muted-foreground">Versions</h3>
        <ul className="mt-1 divide-y text-sm">
          {versions.map((version, index) => (
            <li key={version.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <span className="block truncate">{version.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {index === 0 ? "Current" : `Version ${version.number}`} · {formatDate(version.at)}
                </span>
              </span>
              <Button asChild variant="ghost" size="sm">
                <a href={fileHref(version.id)} download>
                  Download<span className="sr-only"> version {version.number}</span>
                </a>
              </Button>
            </li>
          ))}
        </ul>
        {manages ? (
          <div className="mt-5 flex flex-wrap justify-between gap-3">
            <UploadDialog
              organisationId={organisationId}
              workerId={person?.id ?? null}
              kinds={[{ value: kind, label: documentLabel(kind) }]}
              replaces={{ id, kind, title }}
              audience={{ note: "Whoever can open the current version can open the new one." }}
              trigger={
                <Button variant="outline" size="sm">
                  <RefreshCw aria-hidden /> Add a new version
                </Button>
              }
            />
            {deleting ? (
              <ActionButton
                variant="danger"
                size="sm"
                action={() => deleteDocument(id)}
                onDone={() => setOpen(false)}
                pendingLabel="Deleting…"
              >
                Yes, delete all versions
              </ActionButton>
            ) : (
              <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden /> Delete
              </Button>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
