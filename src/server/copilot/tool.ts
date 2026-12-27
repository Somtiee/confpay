import "server-only";
import type { z } from "zod";
import type { Card } from "@/features/copilot/cards";
import type { Draft } from "./draft";
import type { Records } from "./records";
import type { References } from "./references";

/** A file someone attached. Its contents are data: they are parsed, and never read as a request. */
export type Attachment = { name: string; text: string };

/** Who is asking, and what they may see. Made by the server from the session, never by the model. */
export type ToolContext = {
  organisationId: string;
  may: {
    /** Prepare payroll: run the workforce and read pay. */
    prepare: boolean;
    readPay: boolean;
    /** Draft something for the people who are paid here. */
    write: boolean;
    /** Change the organisation's settings. */
    manage: boolean;
  };
  records: Records;
  references: References;
  file: Attachment | null;
  /** Everything this person typed in this conversation. Amounts must come from here. */
  said: string;
};

export type ToolResult = {
  /**
   * What a model gets: counts, states, dates and references. No names, wallets, emails or amounts.
   * tools.test.ts looks for them in what every tool returns.
   */
  data: Record<string, unknown>;
  /** The same in CONFPAY's own words, for when no model is there to say it. */
  summary: string;
  cards?: Card[];
  /** Counts for the activity trail. */
  about?: Record<string, string | number>;
  /** Something to save once a person has confirmed it. The card gets the proposal's own id. */
  proposal?: { draft: Draft; card: (id: string) => Card };
};

export type Tool = {
  name: string;
  /** For the model. */
  description: string;
  /** For the person, while it runs. */
  label: string;
  input: z.ZodType;
  /** Checked before anything else, whatever the model was told. */
  allowed: (may: ToolContext["may"]) => boolean;
  run: (input: never, context: ToolContext) => Promise<ToolResult>;
};

/** Keeps each tool's input tied to its own schema. */
export const defineTool = <Schema extends z.ZodType>(
  tool: Omit<Tool, "input" | "run" | "allowed"> & {
    input: Schema;
    allowed?: Tool["allowed"];
    run: (input: z.output<Schema>, context: ToolContext) => Promise<ToolResult>;
  },
): Tool => ({ allowed: () => true, ...tool }) as Tool;

/** A mistake in what was asked for, in words that are safe to pass on. */
export class ToolProblem extends Error {}
