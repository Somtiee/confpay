import type { Route } from "next";
import type { PaymentStatus } from "@/components/product/payment-status";
import type { RunState } from "@/features/payroll/runs";
import type { PayState } from "@/server/supabase/database.types";

/*
 * What the copilot shows besides words. The server makes every card out of CONFPAY's own records,
 * for one person with their own permissions. The model neither writes nor sees them.
 */

/** Something found in the records. "error" is a fact; "look" may be right, and a person decides. */
export type Finding = {
  code: string;
  level: "error" | "look";
  /** Who or what it is about, when it is about one thing. */
  who?: string | undefined;
  href?: Route | undefined;
  what: string;
  why: string;
  fix: string;
};

export type RunTag = RunState & {
  id: string;
  name: string;
  kind: string;
  payDate: string;
  people: number;
};

/** Amounts are written out by the server, and null when the reader may not see them. */
export type DraftLine = {
  id: string;
  name: string;
  detail: string;
  amount: string | null;
  note: string;
  /** Why they are not in it. */
  excluded: string | null;
};

export type ChangeRow = {
  id: string;
  name: string;
  change: "new" | "missing" | "changed";
  before: string | null;
  now: string | null;
  percent: number | null;
  unusual: boolean;
};

export type Card =
  | {
      kind: "facts";
      title: string;
      facts: { label: string; value: string; attention?: boolean; href?: Route }[];
    }
  | {
      kind: "people";
      title: string;
      people: {
        id: string;
        name: string;
        detail: string;
        state: PayState;
        note?: string | undefined;
        href: Route;
      }[];
      /** How many more there are than are listed. */
      more: number;
      empty: string;
    }
  | { kind: "findings"; title: string; checked: string; findings: Finding[]; more: number }
  | { kind: "runs"; title: string; runs: RunTag[]; empty: string }
  | {
      kind: "paydays";
      title: string;
      days: { id: string; name: string; payDate: string; note: string; href: Route }[];
      empty: string;
    }
  | {
      kind: "comparison";
      title: string;
      now: { name: string; people: number; total: string | null };
      before: { name: string; people: number; total: string | null };
      changes: ChangeRow[];
      more: number;
    }
  | {
      kind: "draft";
      /** Names the proposal that a person confirms or discards. */
      id: string;
      name: string;
      payDate: string;
      /** How the request was read, for the person to check. */
      reading: string[];
      lines: DraftLine[];
      total: string;
      included: number;
      findings: Finding[];
      schedule: string | null;
    }
  | {
      kind: "message";
      /** Names the proposal that a person confirms or discards. */
      id: string;
      use: "announcement" | "invitation_note";
      title: string;
      body: string;
      audience: string;
      /** Whether they asked for an email. They choose again before it goes. */
      byEmail: boolean;
      reach: { people: number; byEmail: number } | null;
      /** What the records say about the pay run it is about. */
      facts: string[];
    }
  | {
      kind: "payments";
      title: string;
      href: Route;
      people: { id: string; name: string; status: PaymentStatus; why: string; fix: string }[];
    }
  | {
      kind: "report";
      title: string;
      period: string;
      runs: number;
      payments: number;
      total: string;
      parts: { label: string; amount: string; share: number }[];
    }
  | {
      kind: "file";
      title: string;
      rows: number;
      usable: number;
      findings: Finding[];
      more: number;
      href: Route;
      action: string;
    }
  | { kind: "question"; question: string; options: Option[] };

/** An answer to choose. With a task it starts that check; without one its label is what is said. */
export type Option = { label: string; task?: { id: string; subject?: string } };

/** One line of the answer to a question, sent as soon as it is there. */
export type CopilotEvent =
  | { type: "step"; id: string; label: string; state: "running" | "done" | "refused" | "failed" }
  | { type: "text"; delta: string }
  /** What the model's references stand for. Only the reader's browser puts the names in. */
  | { type: "names"; names: Names }
  | { type: "card"; card: Card }
  | {
      type: "end";
      answeredBy: "model" | "checks" | null;
      /** What CONFPAY has to say about how it went. Never the model's words. */
      notice?: string;
      ok: boolean;
    };
export type Names = Record<string, { name: string; href: Route }>;

/** How the model names a record: [[person-1a2b3c4d]]. */
export const REFERENCE = /\[\[((?:person|run|schedule)-[0-9a-f]{10})\]\]/g;
