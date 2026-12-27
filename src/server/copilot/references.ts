import "server-only";
import { createHash } from "node:crypto";
import type { Route } from "next";
import type { Names } from "@/features/copilot/cards";

type Kind = "person" | "run" | "schedule";

/**
 * The names a model gets for people and records: a code that means nothing outside this
 * conversation. It can hand one back to say who it means, and only what the signed-in person may
 * read is ever looked through to find it, so a made-up or borrowed code finds nothing.
 */
export class References {
  /** What has been given out, for the reader's browser to put the names back. */
  readonly names: Names = {};

  constructor(private readonly conversationId: string) {}

  code(kind: Kind, id: string) {
    const digest = createHash("sha256")
      .update(`${this.conversationId}/${kind}/${id}`)
      .digest("hex");
    return `${kind}-${digest.slice(0, 10)}`;
  }

  give(kind: Kind, { id, name, href }: { id: string; name: string; href: Route }) {
    const code = this.code(kind, id);
    this.names[code] = { name, href };
    return code;
  }

  find<T extends { id: string }>(kind: Kind, code: string, among: readonly T[]): T | null {
    const wanted = code.replace(/^\[\[|\]\]$/g, "");
    return among.find(({ id }) => this.code(kind, id) === wanted) ?? null;
  }
}
