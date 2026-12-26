"use client";

import {
  ArrowUp,
  Check,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  LoaderCircle,
  RotateCcw,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { glide, settle } from "@/components/motion/transitions";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { CopilotActionCard } from "@/components/product/copilot-action-card";
import { CopilotMark } from "@/components/product/copilot-mark";
import { CopilotMessage, StreamedText } from "@/components/product/copilot-message";
import { Person } from "@/components/product/person";
import { SampleTag } from "@/components/product/sample-frame";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";
import { type Example, EXAMPLES } from "./script";

const TOKEN = { symbol: "cUSDC", decimals: 6 };

type Turn = { key: number; text: string; example: Example | null };

/**
 * The copilot's workspace. No model is connected yet, so only the scripted examples get an answer;
 * anything else is answered by the application, which says so. `rail` holds what the caller can
 * show beside the conversation.
 */
export function CopilotWorkspace({ rail, className }: { rail?: ReactNode; className?: string }) {
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  const [history, setHistory] = useState<readonly { key: number; entry: string }[]>([]);
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const started = turns.length > 0;
  // Keeps the newest answer in view as it grows, without moving the page around it.
  useEffect(() => {
    const box = scroller.current;
    if (!started || !box || !content.current) return;
    const observer = new ResizeObserver(() =>
      box.scrollTo({ top: box.scrollHeight, behavior: "smooth" }),
    );
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [started]);

  const log = (entry: string) =>
    setHistory((current) => [{ key: (current[0]?.key ?? 0) + 1, entry }, ...current].slice(0, 8));
  const send = (message: string) => {
    const asked = message.trim();
    if (asked === "") return;
    const example = EXAMPLES.find(({ prompt }) => prompt === asked) ?? null;
    setTurns([...turns, { key: turns.length, text: asked, example }]);
    log(example ? `You asked: ${example.title.toLowerCase()}` : "You wrote an instruction");
    setText("");
  };

  return (
    <div
      className={cn("grid min-w-0", rail !== undefined && "xl:grid-cols-[1fr_19rem]", className)}
    >
      <div className="flex h-[min(44rem,82dvh)] min-w-0 flex-col">
        <div
          ref={scroller}
          // Focusable, so the conversation can be scrolled from the keyboard.
          tabIndex={0}
          role="log"
          aria-label="Conversation with the copilot"
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div ref={content} className="mx-auto flex min-h-full max-w-3xl flex-col p-4 sm:p-6">
            {turns.length === 0 ? (
              <Welcome onPick={send} />
            ) : (
              <div className="space-y-6">
                {turns.map(({ key, text: asked, example }) => (
                  <div key={key} className="space-y-5">
                    <CopilotMessage from="you">{asked}</CopilotMessage>
                    {example ? (
                      <Answer example={example} onEvent={log} />
                    ) : (
                      <CopilotMessage from="app">
                        No AI model is connected to CONFPAY yet, so nobody has read this. The
                        examples below show how the copilot will answer.
                      </CopilotMessage>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <Composer
          text={text}
          onChange={setText}
          onSend={send}
          onClear={turns.length > 0 ? () => setTurns([]) : null}
        />
      </div>
      {rail === undefined ? null : (
        <aside
          aria-label="Context for the copilot"
          className="space-y-6 border-t bg-subtle p-5 xl:border-t-0 xl:border-l"
        >
          {rail}
          <History entries={history} />
        </aside>
      )}
    </div>
  );
}

function Welcome({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="my-auto py-6">
      <CopilotMark working className="size-14 rounded-md p-3.5" />
      <h2 className="mt-6 max-w-md text-title">Tell me who to pay, and why.</h2>
      <p className="mt-3 max-w-lg text-muted-foreground">
        I turn an instruction into a draft, compare it with last time and point out what looks odd.
        I can&apos;t approve, sign or send anything.
      </p>
      <ul className="mt-7 grid gap-2.5 sm:grid-cols-3">
        {EXAMPLES.map(({ id, title, prompt }, index) => (
          <li
            key={id}
            className="animate-enter"
            style={{ animationDelay: `${120 + index * 70}ms` }}
          >
            <button
              type="button"
              onClick={() => onPick(prompt)}
              className="flex h-full w-full flex-col rounded-md border bg-surface p-4 text-left text-sm shadow-card transition-[border-color,transform,box-shadow] duration-200 ease-out-soft hover:-translate-y-0.5 hover:border-accent hover:shadow-raised"
            >
              <span className="block font-semibold">{title}</span>
              <span className="mt-1.5 block text-muted-foreground">{prompt}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Composer({
  text,
  onChange,
  onSend,
  onClear,
}: {
  text: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  onClear: (() => void) | null;
}) {
  return (
    <div className="border-t bg-surface p-3 sm:p-4">
      <div className="mx-auto max-w-3xl">
        {onClear ? (
          <div className="-mx-1 mb-3 flex scrollbar-none gap-2 overflow-x-auto px-1 py-0.5">
            <Button variant="ghost" size="sm" onClick={onClear}>
              <RotateCcw aria-hidden /> New
            </Button>
            {EXAMPLES.map(({ id, title, prompt }) => (
              <Button key={id} variant="outline" size="sm" onClick={() => onSend(prompt)}>
                {title}
              </Button>
            ))}
          </div>
        ) : null}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSend(text);
          }}
          className="flex items-end gap-2 rounded-lg border border-input/60 bg-background p-2 transition-[border-color,box-shadow] duration-200 focus-within:border-accent focus-within:shadow-[0_0_0_4px_var(--glow)]"
        >
          <textarea
            aria-label="Instruction for the copilot"
            placeholder="Describe a payout"
            rows={1}
            value={text}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                onSend(text);
              }
            }}
            className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-base outline-none placeholder:text-muted-foreground sm:text-sm"
          />
          <Button
            type="submit"
            variant="accent"
            size="icon"
            className="size-10"
            aria-label="Send"
            disabled={text.trim() === ""}
          >
            <ArrowUp aria-hidden />
          </Button>
        </form>
      </div>
    </div>
  );
}

/** One scripted answer, played the way a model's would arrive: working, words, then the cards. */
function Answer({ example, onEvent }: { example: Example; onEvent: (entry: string) => void }) {
  const { steps, reply, refused } = example;
  const reducedMotion = useReducedMotion();
  const [tick, setTick] = useState(0);
  // One tick a step, then one for the words to arrive.
  const last = steps.length + 1;
  const shown = reducedMotion ? last : tick;

  useEffect(() => {
    if (shown >= last) return;
    const timer = setTimeout(
      () => setTick(shown + 1),
      shown < steps.length ? 620 : reply.split(" ").length * 28 + 250,
    );
    return () => clearTimeout(timer);
  }, [shown, last, steps.length, reply]);

  const thinking = shown < steps.length;
  return (
    <CopilotMessage from="copilot" working={shown < last}>
      <ul className="space-y-1.5 text-sm text-muted-foreground">
        {steps.slice(0, shown + 1).map((step, index) => {
          const done = index < shown;
          return (
            <motion.li
              key={step}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2"
            >
              {done && refused && index === steps.length - 1 ? (
                <CircleSlash aria-hidden className="size-3.5 text-danger" />
              ) : done ? (
                <Check aria-hidden className="size-3.5 text-success" strokeWidth={2.5} />
              ) : (
                <LoaderCircle aria-hidden className="size-3.5 motion-safe:animate-spin" />
              )}
              {step}
            </motion.li>
          );
        })}
      </ul>
      {thinking ? null : (
        <div className="mt-4">
          <StreamedText>{reply}</StreamedText>
        </div>
      )}
      {shown >= last && !refused ? <Cards example={example} onEvent={onEvent} /> : null}
    </CopilotMessage>
  );
}

function Cards({ example, onEvent }: { example: Example; onEvent: (entry: string) => void }) {
  const { draft, comparison, recommendation, readiness } = example;
  const [decision, setDecision] = useState<"kept" | "discarded" | null>(null);
  const decide = (next: "kept" | "discarded") => {
    setDecision(next);
    onEvent(next === "kept" ? "You kept the draft for review" : "You discarded the draft");
  };
  const total = draft?.lines.reduce((sum, { amount }) => sum + amount, 0n) ?? 0n;

  return (
    <div className="mt-5 grid gap-3">
      {draft ? (
        <CopilotActionCard
          source="suggestion"
          title={draft.title}
          className={cn("transition-opacity", decision === "discarded" && "opacity-55")}
          footer={
            <div className="flex flex-wrap items-center gap-2">
              <AnimatePresence mode="wait" initial={false}>
                {decision === null ? (
                  <motion.div key="ask" exit={{ opacity: 0 }} className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => decide("kept")}>
                      Keep as draft
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => decide("discarded")}>
                      Discard
                    </Button>
                  </motion.div>
                ) : (
                  <motion.p
                    key={decision}
                    role="status"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={settle}
                    className="flex items-center gap-2 px-1 py-1.5 font-medium"
                  >
                    {decision === "kept" ? (
                      <>
                        <CircleCheck aria-hidden className="size-4 text-success" />
                        Kept for a person to review. Nothing is approved or paid.
                      </>
                    ) : (
                      <>
                        <CircleSlash aria-hidden className="size-4 text-muted-foreground" />
                        Discarded.
                      </>
                    )}
                  </motion.p>
                )}
              </AnimatePresence>
              <SampleTag className="ml-auto">Sample people</SampleTag>
            </div>
          }
        >
          <ul className="divide-y px-4">
            {draft.lines.map(({ id, name, reason, amount }) => (
              <li key={id} className="flex items-center justify-between gap-3 py-3">
                <Person name={name} detail={reason} />
                <ConfidentialAmount
                  {...TOKEN}
                  value={{ status: "revealed", amount }}
                  className="font-medium"
                />
              </li>
            ))}
            <li className="flex justify-between gap-3 py-3 font-semibold">
              Total
              <ConfidentialAmount {...TOKEN} value={{ status: "revealed", amount: total }} />
            </li>
          </ul>
        </CopilotActionCard>
      ) : null}
      {comparison ? (
        <CopilotActionCard source="verified" title={comparison.title} index={1}>
          <ul className="divide-y px-4">
            {comparison.findings.map(({ name, label, detail, tone }) => (
              <li key={name} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{name}</span>
                  <span className="block text-xs text-muted-foreground">{detail}</span>
                </span>
                {tone === "warning" ? (
                  <StatusBadge tone="warning">{label}</StatusBadge>
                ) : (
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground tabular-nums">
                    {label}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </CopilotActionCard>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {recommendation ? (
          <CopilotActionCard source="suggestion" title="Before you approve" index={2}>
            <p className="px-4 py-3">{recommendation}</p>
          </CopilotActionCard>
        ) : null}
        {readiness ? (
          <CopilotActionCard source="verified" title="Ready to pay?" index={3}>
            <ul className="space-y-2 px-4 py-3">
              {readiness.map(({ label, ok, detail }) => (
                <li key={label} className="flex items-center gap-2">
                  {ok ? (
                    <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                  ) : (
                    <CircleDashed aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="mr-auto">{label}</span>
                  <span className="text-xs text-muted-foreground">{detail}</span>
                </li>
              ))}
            </ul>
          </CopilotActionCard>
        ) : null}
      </div>
    </div>
  );
}

function History({ entries }: { entries: readonly { key: number; entry: string }[] }) {
  return (
    <section>
      <h3 className="font-sans text-sm font-semibold">This session</h3>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          What you ask for and decide is listed here.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5 text-sm text-muted-foreground">
          <AnimatePresence initial={false}>
            {entries.map(({ key, entry }) => (
              <motion.li
                key={key}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={glide}
                className="flex gap-2.5"
              >
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                {entry}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
