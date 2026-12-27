"use client";

import { BadgeDollarSign, CloudCheck, FileSpreadsheet, Save, Send } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { payrollToken } from "@/blockchain/network";
import { ConfidentialProvider } from "@/blockchain/providers";
import { settle } from "@/components/motion/transitions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format-date";
import { submitAction } from "@/lib/submit-action";
import { formatTokenAmount } from "@/lib/token-amount";
import { saveRun, submitRun, suggestAmounts } from "./actions";
import { type Flag, type Line, reviewRun } from "./allocation";
import { ImportPanel } from "./import-panel";
import { newLine, typed } from "./lines";
import { PayrollStudio, type Readiness } from "./payroll-studio";
import type { Candidate } from "./queries";
import { isIsoDate, type Rule } from "./recurrence";
import { RunComparison } from "./run-comparison";
import type { RunInput } from "./schema";
import { TreasuryBalance } from "@/features/money/treasury-balance";

export type EditableRun = {
  id: string;
  version: number;
  name: string;
  payDate: string;
  lines: Line[];
  flags: ReadonlyMap<string, readonly Flag[]>;
  plan: { rule: Rule; members: string[] } | null;
  previous: {
    name: string;
    people: { workerId: string; name: string; amount: bigint }[];
  } | null;
  approvals: number;
};

/** A run while it can still change. It is saved when someone says so, and before it is sent on. */
export function RunEditor({
  organisationId,
  run,
  people,
  readiness,
  treasury,
}: {
  organisationId: string;
  run: EditableRun;
  people: Candidate[];
  readiness: Readiness[];
  treasury: string | null;
}) {
  const toast = useToast();
  const router = useRouter();
  const [version, setVersion] = useState(run.version);
  const [name, setName] = useState(run.name);
  const [payDate, setPayDate] = useState(run.payDate);
  const [lines, setLines] = useState<readonly Line[]>(run.lines);
  const [source, setSource] = useState<RunInput["source"]>();
  const [dirty, setDirty] = useState(false);
  const [importing, setImporting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const { symbol, decimals } = payrollToken;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: Line[]) => {
    setLines(next);
    setDirty(true);
  };
  // Someone may have chosen a wallet, or left, since this page was opened.
  const states = new Map(people.map(({ id, payState }) => [id, payState]));
  const review = reviewRun(
    lines.map((line) => ({ ...line, payState: states.get(line.workerId) ?? line.payState })),
    {
      decimals,
      // Agreed pay was checked against what was saved. An amount typed since then is newer.
      flags: run.flags,
      previous: run.previous && new Map(run.previous.people.map((p) => [p.workerId, p.amount])),
      names: new Map(run.previous?.people.map((p) => [p.workerId, p.name])),
    },
  );
  const ready = review.ready && isIsoDate(payDate);

  const save = async (): Promise<number | null> => {
    const result = await submitAction(
      saveRun(run.id, version, {
        name,
        payDate,
        lines: lines.map((line) => ({
          workerId: line.workerId,
          base: line.base,
          bonus: line.bonus,
          adjustment: line.adjustment,
          note: line.note,
          excluded: line.excluded,
          imported: line.imported ?? false,
        })),
        ...(source ? { source } : {}),
      }),
    );
    if (!result) return null;
    setProblem(result.ok ? null : result.message);
    if (!result.ok) return null;
    setVersion(result.data);
    setDirty(false);
    setSource(undefined);
    setLines(lines.map((line) => ({ ...line, imported: false })));
    return result.data;
  };
  const send = () =>
    startTransition(async () => {
      const saved = dirty ? await save() : version;
      if (saved === null) return;
      const result = await submitAction(submitRun(organisationId, run.id, saved));
      if (!result) return;
      setProblem(result.ok ? null : result.message);
      if (result.ok) router.refresh();
    });
  const fillFromAgreedPay = () =>
    startTransition(async () => {
      const wanted = lines.filter(({ excluded }) => excluded === null);
      const result = await submitAction(
        suggestAmounts(
          organisationId,
          wanted.map(({ workerId }) => workerId),
          run.plan!.rule,
        ),
      );
      if (!result) return;
      if (!result.ok) return toast({ tone: "danger", title: result.message });
      const found = new Map(
        result.data.flatMap(({ workerId, amount }) =>
          amount === null ? [] : [[workerId, typed(BigInt(amount))]],
        ),
      );
      change(lines.map((line) => ({ ...line, base: found.get(line.workerId) ?? line.base })));
      const missing = wanted.length - found.size;
      toast({
        title: `${found.size} ${found.size === 1 ? "amount" : "amounts"} filled in`,
        description:
          missing > 0
            ? `${missing} ${missing === 1 ? "has" : "have"} no agreed pay for a cycle, or are paid by the hour.`
            : "Worked out from agreed pay for one cycle. Check them before you go on.",
      });
    });

  return (
    <div className="space-y-4">
      {problem ? (
        <Alert role="alert" variant="danger">
          {problem}
        </Alert>
      ) : null}
      <Card className="p-4 sm:p-5">
        <div className="grid items-end gap-4 sm:grid-cols-[1fr_12rem_auto]">
          <Field
            label="Name of this run"
            value={name}
            maxLength={120}
            onChange={(event) => {
              setName(event.target.value);
              setDirty(true);
            }}
          />
          <Field
            label="Pay date"
            type="date"
            value={payDate}
            onChange={(event) => {
              setPayDate(event.target.value);
              setDirty(true);
            }}
          />
          <Button
            variant="outline"
            className="h-11"
            disabled={busy || !dirty}
            onClick={() => startTransition(async () => void (await save()))}
          >
            {dirty ? <Save aria-hidden /> : <CloudCheck aria-hidden />}
            <span aria-live="polite">{busy ? "Saving…" : dirty ? "Save draft" : "All saved"}</span>
          </Button>
        </div>
      </Card>
      <ConfidentialProvider>
        <Card className="overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={importing ? "import" : "studio"}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ ...settle, duration: 0.35 }}
            >
              {importing ? (
                <div className="p-4 sm:p-6">
                  <ImportPanel
                    people={people}
                    lines={lines}
                    symbol={symbol}
                    decimals={decimals}
                    onClose={() => setImporting(false)}
                    onUse={(next, from) => {
                      change(next);
                      setSource(from);
                      setImporting(false);
                      toast({
                        title: `${from.rowsUsed} ${from.rowsUsed === 1 ? "amount" : "amounts"} taken from ${from.fileName}`,
                        description: "Save the draft to keep them.",
                      });
                    }}
                  />
                </div>
              ) : (
                <PayrollStudio
                  people={people.map((person) => newLine(person))}
                  lines={lines}
                  onChange={change}
                  review={review}
                  expected={new Set(run.plan?.members)}
                  symbol={symbol}
                  decimals={decimals}
                  readiness={readiness}
                  initialStep={lines.length > 0 ? 1 : 0}
                  summary={
                    treasury ? <TreasuryBalance address={treasury} needed={review.total} /> : null
                  }
                  tools={
                    <div className="flex flex-wrap gap-2">
                      {run.plan ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={fillFromAgreedPay}
                        >
                          <BadgeDollarSign aria-hidden /> Use agreed pay
                        </Button>
                      ) : null}
                      <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
                        <FileSpreadsheet aria-hidden /> Import from a file
                      </Button>
                    </div>
                  }
                  comparison={
                    run.previous ? (
                      <RunComparison
                        previous={run.previous}
                        total={review.total}
                        changes={review.changes}
                      />
                    ) : null
                  }
                  finish={
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
                        {ready
                          ? `${review.included} ${review.included === 1 ? "person" : "people"}, ${formatTokenAmount(review.total, decimals)} ${symbol}, for ${formatDate(payDate)}. ${
                              run.approvals === 1 ? "Someone has" : `${run.approvals} people have`
                            } to approve it, and an appointed signer has to authorise it. Sending it for approval pays nobody.`
                          : "Settle what is marked in red first. You can save this and come back."}
                      </p>
                      <Button variant="accent" disabled={busy || !ready} onClick={send}>
                        <Send aria-hidden /> {busy ? "Sending…" : "Send for approval"}
                      </Button>
                    </div>
                  }
                />
              )}
            </motion.div>
          </AnimatePresence>
        </Card>
      </ConfidentialProvider>
    </div>
  );
}
