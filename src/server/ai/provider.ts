/*
 * The contract between CONFPAY and a model, whoever makes it. The copilot knows only this file, so
 * another model or another company takes a new adapter and one line in index.ts, nothing else.
 */

export type Usage = { input: number; output: number };

export type ToolSpec = {
  name: string;
  description: string;
  /** JSON Schema of an object. */
  parameters: Record<string, unknown>;
};
/** What the model asks for. `input` is whatever it wrote: nothing has checked it yet. */
export type ToolCall = { id: string; name: string; input: unknown };
export type ToolAnswer = { id: string; content: string; failed: boolean };

export type Said = { author: "you" | "copilot"; text: string };

export type ModelStep = { text: string; calls: ToolCall[]; usage: Usage };

/** One question and everything it takes to answer it. The adapter keeps the exchange in its own form. */
export interface ModelTurn {
  /** Goes on until the model has something to say or wants tools. `answers` belong to the last calls. */
  next(options: {
    answers?: readonly ToolAnswer[];
    onText: (delta: string) => void;
    /** Told when it has to let some seconds pass first, because the company allows only so much. */
    onWait?: (seconds: number) => void;
    signal: AbortSignal;
  }): Promise<ModelStep>;
}

export interface ModelProvider {
  /** Kept with each request, such as "anthropic". */
  id: string;
  /** For people: who gets to read what they type. */
  company: string;
  product: string;
  /** For people, in a sentence or two: how long the company holds on to requests. */
  keeps: string;
  model: string;
  begin(options: {
    system: string;
    tools: readonly ToolSpec[];
    history: readonly Said[];
    message: string;
  }): ModelTurn;
}

export type ModelFailure =
  | "key_refused"
  | "out_of_credit"
  | "busy"
  | "used_up"
  | "unavailable"
  | "timeout"
  | "declined"
  | "cut_off"
  | "too_long"
  | "unreadable";

/** Every way a model can let us down. It carries a reason, never what was sent or received. */
export class ModelError extends Error {
  constructor(
    readonly reason: ModelFailure,
    options?: ErrorOptions & { code?: string | undefined },
  ) {
    super(`The model did not answer: ${reason}`, options);
    this.code = options?.code?.replace(/[^\w .-]/g, "").slice(0, 26);
  }
  /** What the company calls it, such as "400 model_not_found". For whoever looks after the site. */
  readonly code: string | undefined;
}
