"use client";

import {
  ArrowRight,
  ArrowUp,
  BadgeCheck,
  BotOff,
  Check,
  ChevronDown,
  CircleSlash,
  FileSearch,
  FileSpreadsheet,
  GitCompareArrows,
  History,
  LoaderCircle,
  type LucideIcon,
  Paperclip,
  ReceiptText,
  RotateCcw,
  SearchCheck,
  Sparkles,
  Square,
  Users,
  WalletMinimal,
  WandSparkles,
  Wrench,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { settle } from "@/components/motion/transitions";
import { useReducedMotion } from "@/components/motion/use-reduced-motion";
import { CopilotMark } from "@/components/product/copilot-mark";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Signal } from "@/server/copilot/briefing";
import { cn } from "@/lib/utils";
import { CardView } from "./card-view";
import type { Card, Names, Option } from "./cards";
import { MAX_FILE, MAX_QUESTION } from "./question";
import { isTaskId, PROMPTS, TASKS, taskDetails, type TaskId } from "./tasks";
import { type Asked, type Job, useCopilot } from "./use-copilot";
import { Written } from "./written";

type Subject = NonNullable<Asked["subject"]>;
export type Start = { task: TaskId; subject: Subject | null };

const ICONS: Record<TaskId, LucideIcon> = {
  prepare: WandSparkles,
  prepare_after: WandSparkles,
  changes: GitCompareArrows,
  check: SearchCheck,
  profiles: Users,
  duplicates: FileSearch,
  wallets: WalletMinimal,
  recent: History,
  payment: Wrench,
  report: ReceiptText,
  file: FileSpreadsheet,
};
/** In the order of a payday. Those that need something else first are offered where that is. */
const LAUNCHER: readonly TaskId[] = [
  "prepare",
  "changes",
  "check",
  "profiles",
  "payment",
  "report",
  "duplicates",
  "recent",
];

/** Where work is asked for, done in the open and decided on. `children` stands beside it. */
export function Console({
  organisationId,
  name,
  signals,
  prepares,
  ai,
  before,
  start,
  children,
}: {
  organisationId: string;
  name: string;
  signals: readonly Signal[];
  prepares: boolean;
  /** Whether words are understood here, and if not, what to say about it. */
  ai: { on: true } | { on: false; why: string };
  before: { id: string; jobs: Job[]; names: Names } | null;
  /** What a link from another page asks for. */
  start: Start | null;
  children: ReactNode;
}) {
  const { jobs, names, working, ask, stop, startOver } = useCopilot(organisationId, before);
  const [text, setText] = useState("");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const earlier = jobs.filter(({ past }) => past);
  const now = jobs.filter(({ past }) => !past);
  const tasks = LAUNCHER.filter((id) => prepares || taskDetails(id).needs !== "prepare");

  const run = (task: TaskId, subject: Subject | null = null) =>
    void ask({ ask: { type: "task", task }, subject, ...(file ? { file } : {}) });
  const say = (message: string) => {
    if (message.trim() === "" || working) return;
    setText("");
    void ask({ ask: { type: "message", text: message.trim() }, ...(file ? { file } : {}) });
  };
  const choose = (option: Option) => {
    const { task } = option;
    if (!task || !isTaskId(task.id)) return say(option.label);
    const [kind] = Object.keys(taskDetails(task.id).subject ?? {}) as Subject["kind"][];
    run(task.id, task.subject && kind ? { kind, id: task.subject } : null);
  };

  // A link asks once. Reloading the page, or coming back to it, should not ask again.
  // On a slow connection someone may type before the page is ready. What they wrote still counts.
  useEffect(() => {
    if (box.current?.value) setText(box.current.value);
  }, []);

  const started = useRef(false);
  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    run(start.task, start.subject);
  });

  const attach = async (chosen: File | undefined) => {
    if (!chosen) return;
    setFile(null);
    setProblem(null);
    if (chosen.size > MAX_FILE) {
      return setProblem("This file is too large. Use a CSV file with at most 500 rows.");
    }
    try {
      const read = new TextDecoder("utf-8", { fatal: true }).decode(await chosen.arrayBuffer());
      if (read.trim() === "") return setProblem("This file is empty.");
      setFile({ name: chosen.name.slice(0, 200), text: read });
    } catch {
      setProblem("This is not a CSV file we can read. In Excel, save it as CSV UTF-8.");
    }
  };

  const bar = (
    <div className="rounded-lg border border-input/40 bg-raised p-2.5 shadow-raised">
      {now.length === 0 && ai.on ? (
        <div className="mb-2 flex scrollbar-none gap-1.5 overflow-x-auto p-0.5">
          {PROMPTS.map((prompt) => (
            <Button key={prompt} variant="outline" size="sm" onClick={() => say(prompt)}>
              {prompt}
            </Button>
          ))}
        </div>
      ) : null}
      {problem ? (
        <Alert role="alert" variant="danger" className="mb-2">
          {problem}
        </Alert>
      ) : null}
      {file ? (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-md bg-subtle p-2 pl-3 text-sm">
          <FileSpreadsheet aria-hidden className="size-4 shrink-0 text-accent-text" />
          <span className="min-w-0 flex-1 truncate font-medium">{file.name}</span>
          <Button size="sm" disabled={working} onClick={() => run("file")}>
            Check this file
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-9"
            aria-label={`Remove ${file.name}`}
            onClick={() => setFile(null)}
          >
            <X aria-hidden />
          </Button>
        </div>
      ) : null}
      <Composer
        ref={box}
        text={text}
        ai={ai}
        working={working}
        onText={setText}
        onSay={say}
        onStop={stop}
        onFile={attach}
      />
    </div>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        <Briefing name={name} signals={signals} busy={working} onPick={run} />

        {earlier.length > 0 ? (
          <details className="group">
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-md px-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              <History aria-hidden className="size-4" />
              {earlier.length === 1
                ? "One earlier question"
                : `${earlier.length} earlier questions`}
              <ChevronDown
                aria-hidden
                className="size-4 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <div className="mt-2 space-y-4">
              {earlier.map((job) => (
                <JobView
                  key={job.key}
                  job={job}
                  names={names}
                  organisationId={organisationId}
                  last={false}
                  onOption={choose}
                />
              ))}
            </div>
          </details>
        ) : null}
        {now.length === 0 ? (
          <>
            {bar}
            <section aria-labelledby="copilot-tasks" className="panel p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
                <h2 id="copilot-tasks" className="text-heading">
                  What should I look into?
                </h2>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <BadgeCheck aria-hidden className="size-3.5 text-success" />
                  Checked by CONFPAY itself, no AI needed
                </p>
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {tasks.map((id, index) => (
                  <Launch key={id} id={id} index={index} onRun={() => run(id)} />
                ))}
              </ul>
            </section>
          </>
        ) : (
          <>
            <div role="log" aria-label="Your questions and what was found" className="space-y-4">
              {now.map((job, index) => (
                <div
                  key={job.key}
                  // Leaves room to bring a short, new one to the top of the screen.
                  className={index === now.length - 1 ? "min-h-[calc(100dvh-14rem)]" : undefined}
                >
                  <JobView
                    job={job}
                    names={names}
                    organisationId={organisationId}
                    last={index === now.length - 1}
                    onOption={choose}
                  />
                </div>
              ))}
            </div>
            <div className="flex scrollbar-none gap-1.5 overflow-x-auto p-0.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={working}
                onClick={() => {
                  startOver();
                  box.current?.focus();
                }}
              >
                <RotateCcw aria-hidden /> Start over
              </Button>
              {tasks.map((id) => (
                <Button
                  key={id}
                  variant="outline"
                  size="sm"
                  disabled={working}
                  onClick={() => run(id)}
                >
                  {TASKS[id].title}
                </Button>
              ))}
            </div>
            <div className="sticky bottom-20 z-10 lg:bottom-4">{bar}</div>
          </>
        )}
      </div>
      {children}
    </div>
  );
}

function Briefing({
  name,
  signals,
  busy,
  onPick,
}: {
  name: string;
  signals: readonly Signal[];
  busy: boolean;
  onPick: (task: TaskId, subject: Subject | null) => void;
}) {
  return (
    <header
      data-theme="dark"
      className="@container animate-enter overflow-hidden stage text-foreground"
    >
      <div className="flex items-center gap-4 p-5 sm:p-7">
        <CopilotMark working={busy} className="size-12 rounded-md p-3" />
        <div className="min-w-0">
          <h1 className="text-page break-words">
            {name ? `${name}, here is your payroll` : "Here is your payroll"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            I check, compare and draft. People approve and sign.
          </p>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-px border-t bg-border @3xl:grid-cols-4">
        {signals.map(({ id, label, value, note, attention, action, task, subject }) => (
          <li key={id} className="min-w-0 bg-surface">
            <button
              type="button"
              disabled={busy}
              onClick={() => onPick(task, subject)}
              className="group flex h-full w-full flex-col px-4 py-4 text-left transition-colors hover:bg-raised focus-visible:-outline-offset-2 disabled:cursor-default sm:px-5"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    attention ? "bg-warning" : "bg-success",
                  )}
                />
                {label}
              </span>
              <span className="mt-1.5 font-display text-xl font-semibold tabular-nums sm:text-2xl">
                {value}
              </span>
              <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{note}</span>
              <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-accent-text">
                {action}
                <ArrowRight
                  aria-hidden
                  className="size-3.5 shrink-0 transition-transform duration-300 group-hover:translate-x-1"
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </header>
  );
}

function Launch({ id, index, onRun }: { id: TaskId; index: number; onRun: () => void }) {
  const { title, hint } = TASKS[id];
  const Icon = ICONS[id];
  return (
    <li className="animate-enter" style={{ animationDelay: `${60 + index * 35}ms` }}>
      <button
        type="button"
        onClick={onRun}
        className="group flex h-full w-full items-center gap-3.5 rounded-md border bg-surface p-3.5 text-left text-sm transition-[border-color,box-shadow,transform] duration-200 ease-out-soft hover:-translate-y-0.5 hover:border-accent hover:shadow-raised"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-sm bg-accent-soft text-accent-text">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block text-xs text-muted-foreground">{hint}</span>
        </span>
        <ArrowRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 group-hover:translate-x-1"
        />
      </button>
    </li>
  );
}

const STATES = {
  working: { icon: LoaderCircle, label: "Working on it", tone: "text-accent-text" },
  failed: { icon: CircleSlash, label: "Did not work", tone: "text-danger" },
  stopped: { icon: CircleSlash, label: "Stopped", tone: "text-muted-foreground" },
} as const;

/** One thing that was asked: what is being done about it, what was found, and who says so. */
function JobView({
  job,
  names,
  organisationId,
  last,
  onOption,
}: {
  job: Job;
  names: Names;
  organisationId: string;
  last: boolean;
  onOption: (option: Option) => void;
}) {
  const { asked, byModel, fileName, steps, text, cards, notice, state, past } = job;
  const reducedMotion = useReducedMotion();
  const frame = useRef<HTMLElement>(null);
  // Brings a new one to the top of the screen, once. After that the page stays where the reader is.
  useEffect(() => {
    if (past) return;
    frame.current?.scrollIntoView({
      block: "start",
      behavior: reducedMotion ? "instant" : "smooth",
    });
    // Only when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const working = state === "working";
  const {
    icon: Icon,
    label,
    tone,
  } = state !== "done"
    ? STATES[state]
    : byModel
      ? { icon: Sparkles, label: "Answered by AI, from your records", tone: "text-accent-text" }
      : { icon: BadgeCheck, label: "Checked by CONFPAY, no AI used", tone: "text-success" };

  // Once there is something to decide on, what led to it steps back.
  const decisive = cards.filter(({ kind }) => kind === "draft" || kind === "question");
  const shown = decisive.length > 0 && !working ? decisive : cards;
  const evidence = shown === cards ? [] : cards.filter((card) => !decisive.includes(card));
  const view = (card: Card) => (
    <CardView
      key={card.kind === "draft" ? card.id : cards.indexOf(card)}
      card={card}
      organisationId={organisationId}
      past={!last}
      onOption={onOption}
    />
  );

  return (
    <motion.article
      ref={frame}
      aria-busy={working}
      initial={past ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={settle}
      className="scroll-mt-20 overflow-hidden panel"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 border-b px-4 py-3.5 sm:px-5">
        <h2 className="min-w-0 flex-1 basis-64 font-sans text-base font-semibold break-words">
          <span className="sr-only">You asked: </span>
          {asked}
          {fileName ? (
            <span className="mt-1 flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
              <Paperclip aria-hidden className="size-3" /> {fileName}
            </span>
          ) : null}
        </h2>
        <p className={cn("flex items-center gap-1.5 pt-0.5 text-xs font-medium", tone)}>
          <Icon
            aria-hidden
            className={cn("size-3.5 shrink-0", working && "motion-safe:animate-spin")}
          />
          {label}
        </p>
      </header>
      <div className="space-y-4 px-4 py-4 sm:px-5">
        {steps.length > 0 || working ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            {steps.map(({ id, label: step, state: how }) => (
              <li key={id} className="flex animate-fade-in items-center gap-1.5">
                {how === "running" ? (
                  <LoaderCircle aria-hidden className="size-3.5 motion-safe:animate-spin" />
                ) : how === "done" ? (
                  <Check aria-hidden className="size-3.5 text-success" strokeWidth={2.5} />
                ) : (
                  <CircleSlash aria-hidden className="size-3.5 text-danger" />
                )}
                {step}
                {how === "refused" ? ", not allowed" : how === "failed" ? ", did not work" : ""}
              </li>
            ))}
            {working && steps.every(({ state: how }) => how !== "running") ? (
              <li className="flex items-center gap-1.5">
                <LoaderCircle aria-hidden className="size-3.5 motion-safe:animate-spin" />
                {text === "" ? "Reading your request" : "Writing"}
              </li>
            ) : null}
          </ul>
        ) : null}
        {text ? (
          <Written names={names} streaming={working}>
            {text}
          </Written>
        ) : null}
        {shown.map(view)}
        {evidence.length > 0 ? (
          <details className="group">
            <summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronDown
                aria-hidden
                className="size-4 transition-transform duration-200 group-open:rotate-180"
              />
              What it looked at
            </summary>
            <div className="mt-2 space-y-4">{evidence.map(view)}</div>
          </details>
        ) : null}
        {past ? (
          <p className="text-xs text-muted-foreground">
            Only the words are kept. Ask again to see the details as they are now.
          </p>
        ) : null}
        {notice ? (
          <Alert variant={state === "failed" ? "danger" : "info"} role="status">
            {notice}
          </Alert>
        ) : null}
      </div>
    </motion.article>
  );
}

function Composer({
  ref,
  text,
  ai,
  working,
  onText,
  onSay,
  onStop,
  onFile,
}: {
  ref: React.Ref<HTMLTextAreaElement>;
  text: string;
  ai: { on: true } | { on: false; why: string };
  working: boolean;
  onText: (text: string) => void;
  onSay: (text: string) => void;
  onStop: () => void;
  onFile: (file: File | undefined) => void;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSay(text);
  };
  return (
    <form onSubmit={submit} className="flex items-end gap-1.5">
      <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring">
        <span className="sr-only">Attach a CSV file to check</span>
        <Paperclip aria-hidden className="size-5" />
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => {
            onFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>
      {ai.on ? (
        <textarea
          ref={ref}
          aria-label="Ask or instruct the copilot"
          placeholder="Ask for anything about payroll"
          rows={1}
          maxLength={MAX_QUESTION}
          value={text}
          onChange={(event) => onText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSay(text);
            }
          }}
          className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-md bg-transparent px-2 py-2.5 text-base outline-none placeholder:text-muted-foreground"
        />
      ) : (
        <p className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-2 text-sm text-muted-foreground">
          <BotOff aria-hidden className="size-4 shrink-0" />
          {ai.why}
        </p>
      )}
      {working ? (
        <Button type="button" variant="outline" size="icon" aria-label="Stop" onClick={onStop}>
          <Square aria-hidden className="fill-current" />
        </Button>
      ) : ai.on ? (
        <Button
          type="submit"
          variant="accent"
          size="icon"
          aria-label="Send"
          disabled={text.trim() === ""}
        >
          <ArrowUp aria-hidden />
        </Button>
      ) : null}
    </form>
  );
}
