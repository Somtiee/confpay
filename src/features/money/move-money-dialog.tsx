"use client";

import { ArrowRight, Check, Eye, LoaderCircle, LockKeyhole } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Hex } from "viem";
import { payrollToken } from "@/blockchain/network";
import { moneyProblem, type Problem } from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";
import type { ShieldStep, UnshieldStep } from "@/blockchain/confidential-wallet";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { formatTokenAmount, parseTokenAmount } from "@/lib/token-amount";
import { TransactionLink } from "./transaction-link";

export type Direction = "shield" | "unshield";

const COPY = {
  shield: {
    title: "Shield test USDC",
    description: "Turns public test USDC into a confidential balance you can pay people from.",
    action: "Shield",
    done: "Shielded",
    facts: [
      { hidden: false, text: "Everyone can see this deposit, its amount and your address." },
      { hidden: true, text: "Your confidential balance from then on, and what you pay out of it." },
    ],
    prompts: "Your wallet will ask twice: once to allow this amount, once to deposit it.",
  },
  unshield: {
    title: "Unshield to test USDC",
    description: "Turns confidential balance back into public test USDC in the same wallet.",
    action: "Unshield and make public",
    done: "Unshielded",
    facts: [
      { hidden: false, text: "Everyone will see this amount and your address, for good." },
      { hidden: true, text: "What stays in your confidential balance." },
    ],
    prompts:
      "Your wallet will ask twice, about a minute apart. Unshielding exactly what you were just paid shows everyone what you were paid.",
  },
} as const;

const PROGRESS: Record<ShieldStep | UnshieldStep, string> = {
  approving: "Allow this amount in your wallet (1 of 2)",
  shielding: "Confirm the deposit in your wallet (2 of 2)",
  confirming: "Waiting for the network to record it",
  encrypting: "Encrypting, then confirm in your wallet (1 of 2)",
  decrypting: "Zama's network is opening the amount",
  finalising: "Confirm the withdrawal in your wallet (2 of 2)",
};

type Stage =
  | { at: "enter" }
  | { at: "confirm"; amount: bigint }
  | { at: "moving"; amount: bigint; step: ShieldStep | UnshieldStep }
  | { at: "done"; amount: bigint; hash: Hex };

/** Moves money between the public token and the confidential one, after saying what that reveals. */
export function MoveMoneyDialog({
  direction,
  available,
  onClose,
  onMoved,
}: {
  direction: Direction;
  /** What can be moved, when that is known. A confidential balance may still be sealed. */
  available: bigint | undefined;
  onClose: () => void;
  onMoved: () => Promise<void>;
}) {
  const wallet = useConfidentialWallet();
  const [stage, setStage] = useState<Stage>({ at: "enter" });
  const [input, setInput] = useState("");
  const [invalid, setInvalid] = useState<string>();
  const [problem, setProblem] = useState<Problem | null>(null);
  const copy = COPY[direction];
  const { symbol, decimals } = payrollToken;
  const unit = direction === "shield" ? "USDCMock" : symbol;

  const review = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseTokenAmount(input, decimals);
    if (amount === null) return setInvalid("Enter an amount above zero, with up to 6 decimals");
    if (available !== undefined && amount > available)
      return setInvalid("That is more than you have");
    setInvalid(undefined);
    setStage({ at: "confirm", amount });
  };

  const move = async (amount: bigint) => {
    setProblem(null);
    const onStep = (step: ShieldStep | UnshieldStep) => setStage({ at: "moving", amount, step });
    onStep(direction === "shield" ? "approving" : "encrypting");
    try {
      // Checking a confidential balance, or withdrawing from one, needs permission to decrypt it.
      if (direction === "unshield" && !(await wallet.isUnlocked())) await wallet.unlock();
      const hash = await wallet[direction](amount, onStep);
      setStage({ at: "done", amount, hash });
    } catch (error) {
      setProblem(moneyProblem(error));
      setStage({ at: "confirm", amount });
    }
    await onMoved();
  };

  const moving = stage.at === "moving";
  return (
    <Dialog open onOpenChange={(open) => !open && !moving && onClose()}>
      <DialogContent
        title={stage.at === "done" ? copy.done : copy.title}
        description={stage.at === "done" ? undefined : copy.description}
      >
        {stage.at === "enter" ? (
          <form onSubmit={review} noValidate className="space-y-5">
            <Field
              label={`Amount in ${unit}`}
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={input}
              onChange={(event) => setInput(event.target.value)}
              error={invalid}
              hint={
                available === undefined
                  ? undefined
                  : `You have ${formatTokenAmount(available, decimals)}`
              }
            />
            <Button type="submit" variant="accent" className="w-full">
              Review <ArrowRight aria-hidden />
            </Button>
          </form>
        ) : stage.at === "done" ? (
          <div className="space-y-5" role="status">
            <p className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                <Check aria-hidden className="size-5" />
              </span>
              <span>
                <span className="block font-semibold tabular-nums">
                  {formatTokenAmount(stage.amount, decimals)} {unit}
                </span>
                <TransactionLink hash={stage.hash} />
              </span>
            </p>
            <Button className="w-full" onClick={onClose}>
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="font-display text-3xl font-semibold tabular-nums">
              {formatTokenAmount(stage.amount, decimals)}{" "}
              <span className="text-lg text-muted-foreground">{unit}</span>
            </p>
            <ul className="space-y-3 rounded-md border bg-subtle p-4 text-sm">
              {copy.facts.map(({ hidden, text }) => (
                <li key={text} className="flex gap-3">
                  {hidden ? (
                    <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-text" />
                  ) : (
                    <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  )}
                  <span>
                    <span className="font-semibold">{hidden ? "Stays private: " : "Public: "}</span>
                    {text}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">{copy.prompts}</p>
            {problem ? (
              <Alert role="alert" variant="danger">
                <p className="font-medium">{problem.title}</p>
                <p>{problem.description}</p>
              </Alert>
            ) : null}
            {moving ? (
              <p
                role="status"
                className="flex items-center gap-3 rounded-md bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text"
              >
                <LoaderCircle aria-hidden className="size-4 shrink-0 animate-spin" />
                {PROGRESS[stage.step]}
              </p>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStage({ at: "enter" })}>
                  Back
                </Button>
                <Button
                  variant="accent"
                  className="min-w-0 flex-1"
                  onClick={() => move(stage.amount)}
                >
                  {copy.action}
                </Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
