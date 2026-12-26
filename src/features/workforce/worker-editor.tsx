"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { ServerForm } from "@/components/server-form";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { saveDetails } from "./actions";
import { DetailFields } from "./detail-fields";
import { detailsSchema, type WorkerDetails } from "./fields";

export function WorkerEditor({
  workerId,
  details,
  departments,
}: {
  workerId: string;
  details: WorkerDetails;
  departments: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="-mr-3">
          <Pencil aria-hidden /> Edit
        </Button>
      </SheetTrigger>
      <SheetContent title="Employment details" side="right">
        <div className="px-3 pb-4">
          <ServerForm
            schema={detailsSchema}
            defaultValues={details}
            action={(values) => saveDetails(workerId, values)}
            onSuccess={() => {
              setOpen(false);
              toast({ tone: "success", title: "Details saved" });
            }}
            submitLabel="Save details"
            pendingLabel="Saving…"
          >
            {(form) => <DetailFields form={form} departments={departments} />}
          </ServerForm>
        </div>
      </SheetContent>
    </Sheet>
  );
}
