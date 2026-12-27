"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Card, CopilotEvent, Names } from "./cards";
import type { Question } from "./question";
import { taskDetails } from "./tasks";

export type Job = {
  key: string;
  asked: string;
  /** Whether a model is meant to answer. One of CONFPAY's own checks otherwise. */
  byModel: boolean;
  fileName: string | null;
  steps: Extract<CopilotEvent, { type: "step" }>[];
  text: string;
  cards: Card[];
  /** What CONFPAY has to say about how it went. */
  notice: string | null;
  state: "working" | "done" | "failed" | "stopped";
  /** From an earlier visit. Only the words of it were kept. */
  past?: boolean;
};
export type Asked = Pick<Question, "ask"> & Partial<Pick<Question, "subject" | "file">>;

const LOST =
  "The connection was lost before the answer was complete. Nothing is saved without your confirmation, so it is safe to ask again.";

function apply(job: Job, event: CopilotEvent): Job {
  switch (event.type) {
    case "step": {
      const known = job.steps.some(({ id }) => id === event.id);
      return {
        ...job,
        steps: known
          ? job.steps.map((step) => (step.id === event.id ? event : step))
          : [...job.steps, event],
      };
    }
    case "text":
      return { ...job, text: job.text + event.delta };
    case "card":
      return { ...job, cards: [...job.cards, event.card] };
    case "end":
      return { ...job, state: event.ok ? "done" : "failed", notice: event.notice ?? null };
    default:
      return job;
  }
}

/** Reads the answer line by line, as the server writes it. */
async function* eventsOf(body: ReadableStream<Uint8Array>): AsyncGenerator<CopilotEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
    rest = lines.pop()!;
    for (const line of lines) if (line !== "") yield JSON.parse(line) as CopilotEvent;
  }
}

/** What was asked and answered, one question at a time. */
export function useCopilot(
  organisationId: string,
  before: { id: string; jobs: Job[]; names: Names } | null,
) {
  const [conversation, setConversation] = useState(before?.id ?? null);
  const [jobs, setJobs] = useState<readonly Job[]>(before?.jobs ?? []);
  const [names, setNames] = useState<Names>(before?.names ?? {});
  const router = useRouter();
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const ask = async ({ ask: question, subject = null, file = null }: Asked) => {
    if (running.current) return;
    const stop = new AbortController();
    running.current = stop;
    const key = crypto.randomUUID();
    const conversationId = conversation ?? crypto.randomUUID();
    setConversation(conversationId);
    const update = (change: (job: Job) => Job) =>
      setJobs((all) => all.map((job) => (job.key === key ? change(job) : job)));
    const fail = (notice: string) => update((job) => ({ ...job, state: "failed", notice }));

    setJobs((all) => [
      ...all,
      {
        key,
        asked: question.type === "message" ? question.text : taskDetails(question.task).title,
        byModel: question.type === "message",
        fileName: file?.name ?? null,
        steps: [],
        text: "",
        cards: [],
        notice: null,
        state: "working",
      },
    ]);
    try {
      const response = await fetch("/app/employer/copilot/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organisationId,
          conversationId,
          ask: question,
          subject,
          file,
        } satisfies Question),
        signal: stop.signal,
      });
      if (!response.ok || !response.body) {
        const refusal = (await response.json().catch(() => null)) as { message?: string } | null;
        return fail(refusal?.message ?? "The copilot could not be reached. Try again in a moment.");
      }
      let ended = false;
      for await (const event of eventsOf(response.body)) {
        if (event.type === "names") setNames((known) => ({ ...known, ...event.names }));
        else update((job) => apply(job, event));
        ended ||= event.type === "end";
      }
      if (!ended) fail(LOST);
    } catch {
      if (stop.signal.aborted) {
        update((job) => ({
          ...job,
          state: "stopped",
          notice: "You stopped this. Nothing was saved.",
        }));
      } else fail(LOST);
    } finally {
      running.current = null;
      // What it did is listed beside it.
      router.refresh();
    }
  };

  return {
    jobs,
    names,
    working: jobs.at(-1)?.state === "working",
    ask,
    stop: () => running.current?.abort(),
    startOver: () => {
      setJobs([]);
      setNames({});
      setConversation(null);
    },
  };
}
