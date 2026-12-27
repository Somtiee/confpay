"use client";

import { Eye, EyeOff, LockKeyhole, PenLine } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { payrollToken } from "@/blockchain/network";
import { settle } from "@/components/motion/transitions";
import { fieldError, ServerForm } from "@/components/server-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { PagedList } from "@/components/ui/paged-list";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { formatTokenAmount } from "@/lib/token-amount";
import { type AgreedPay as Entry, revealPay, savePay } from "./actions";
import { labelOf, PAY_UNITS, paySchema } from "./fields";

/**
 * What someone has been promised. The page never receives it: it is fetched when somebody asks, and
 * that they asked goes in the activity log. This is ordinary encryption by CONFPAY's server, so it
 * does not wear the seal of an on-chain amount.
 */
export function AgreedPay({
  workerId,
  records,
  editable,
}: {
  workerId: string;
  /** How many there are, so the button can say whether there is anything to open. */
  records: number;
  editable: boolean;
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const open = () =>
    startTransition(async () => {
      const result = await submitAction(revealPay(workerId));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      setEntries(result.ok ? result.data : null);
    });
  const [current, ...earlier] = entries ?? [];

  return (
    <div className="px-5 pt-2 pb-5 text-sm">
      {problem ? (
        <Alert role="alert" variant="danger" className="mb-4">
          {problem}
        </Alert>
      ) : null}
      <AnimatePresence initial={false} mode="wait">
        {current ? (
          <motion.div
            key="open"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={settle}
          >
            <p className="font-display text-2xl font-semibold tabular-nums">
              {formatTokenAmount(BigInt(current.amount), payrollToken.decimals)}{" "}
              <span className="text-base font-medium text-muted-foreground">
                {payrollToken.symbol}
              </span>
            </p>
            <p className="mt-1 text-muted-foreground">
              {labelOf(PAY_UNITS, current.unit)}, from {formatDate(current.from)}
            </p>
            {earlier.length > 0 ? (
              <PagedList size={6} label="Earlier" className="mt-4 space-y-1.5 border-t pt-3">
                {earlier.map((entry) => (
                  <li key={entry.recordedAt} className="flex justify-between gap-3">
                    <span className="text-muted-foreground">From {formatDate(entry.from)}</span>
                    <span className="tabular-nums">
                      {formatTokenAmount(BigInt(entry.amount), payrollToken.decimals)}{" "}
                      <span className="text-muted-foreground">
                        {labelOf(PAY_UNITS, entry.unit)?.toLowerCase()}
                      </span>
                    </span>
                  </li>
                ))}
              </PagedList>
            ) : null}
          </motion.div>
        ) : (
          <motion.p
            key="closed"
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="flex items-start gap-3 text-muted-foreground"
          >
            <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" />
            {records === 0
              ? "Nothing recorded. Payments work without it."
              : "Encrypted in the database. Opening it is noted in the activity log."}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="mt-5 flex flex-wrap gap-2">
        {current ? (
          <Button variant="outline" size="sm" onClick={() => setEntries(null)}>
            <EyeOff aria-hidden /> Hide
          </Button>
        ) : records > 0 ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={open}>
            <Eye aria-hidden /> {busy ? "Opening…" : "Open"}
          </Button>
        ) : null}
        {editable ? (
          <PayDialog
            workerId={workerId}
            first={records === 0}
            onSaved={() => {
              // What is on screen is out of date now.
              if (entries) open();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function PayDialog({
  workerId,
  first,
  onSaved,
}: {
  workerId: string;
  first: boolean;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <PenLine aria-hidden /> {first ? "Record pay" : "Change"}
        </Button>
      </DialogTrigger>
      <DialogContent
        title={first ? "Record agreed pay" : "Change agreed pay"}
        description="A record for your payroll team. It pays nobody by itself, and earlier amounts are kept."
      >
        <ServerForm
          schema={paySchema}
          defaultValues={{ amount: "", unit: "month", effectiveFrom: "" }}
          action={(values) => savePay(workerId, values)}
          onSuccess={() => {
            setOpen(false);
            toast({ tone: "success", title: "Pay recorded", description: "It is encrypted." });
            onSaved();
          }}
          submitLabel="Save"
          pendingLabel="Encrypting…"
        >
          {(form) => (
            <>
              <Field
                label={`Amount in ${payrollToken.symbol}`}
                inputMode="decimal"
                autoComplete="off"
                error={fieldError(form, "amount")}
                {...form.register("amount")}
              />
              <NativeSelect
                label="For"
                placeholder="Choose"
                options={PAY_UNITS}
                error={fieldError(form, "unit")}
                {...form.register("unit")}
              />
              <Field
                label="From (optional)"
                hint="Today, if you leave it empty"
                type="date"
                error={fieldError(form, "effectiveFrom")}
                {...form.register("effectiveFrom")}
              />
            </>
          )}
        </ServerForm>
      </DialogContent>
    </Dialog>
  );
}
