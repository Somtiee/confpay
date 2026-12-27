import "server-only";
import { z } from "zod";
import { AUDIENCES } from "@/features/announcements/audience";
import { REFERENCE } from "@/features/copilot/cards";
import { runDisplay } from "@/features/payroll/runs";
import { formatDate } from "@/lib/format-date";
import { sealingConfigured } from "@/server/sealed";
import type { Draft } from "../draft";
import { defineTool, type ToolContext, ToolProblem } from "../tool";
import { claimsPaid, namesAnAmount } from "../wording";
import { findRun, findSchedule, reference } from "./shared";

export const createMessageDraft = defineTool({
  name: "create_message_draft",
  label: "Writing a draft message",
  description:
    "Shows the person a message to look at before anything happens with it. announcement: a notice for the people the organisation pays, such as news or an upcoming payday, shown in their portal and by email if the person chooses. invitation_note: a few words added to every invitation the organisation emails. It posts and sends nothing: only the person can, with a button, and only if they are allowed to. Never put an amount or anyone's name in it, and never say that people were paid unless a tool showed the pay run as paid.",
  input: z.object({
    use: z.enum(["announcement", "invitation_note"]),
    title: z.string().trim().min(1).max(120).optional().describe("Needed for an announcement"),
    message: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .describe("Plain text in the organisation's own voice. At most 600 characters for a note"),
    audience: z.enum(["everyone", "employee", "contractor"]).optional(),
    by_email: z.boolean().optional().describe("Only when the person asked for an email"),
    run: reference("run").optional().describe("The pay run it is about, if there is one"),
  }),
  allowed: ({ write }) => write,
  async run({ use, title, message, audience = "everyone", by_email = false, run }, context) {
    if (!sealingConfigured) {
      throw new ToolProblem("Drafts cannot be kept yet, because this site has no encryption key.");
    }
    const words = await named(message, context);
    const heading = title && (await named(title, context));
    const all = `${heading ?? ""}\n${words}`;
    if (namesAnAmount(all)) {
      throw new ToolProblem(
        "A message may not hold an amount, because many people read it. Write it without one.",
      );
    }
    const about = run ? await findRun(context, run) : null;
    if (claimsPaid(all) && about?.status !== "completed") {
      throw new ToolProblem(
        about
          ? `The records do not say that everyone in this run was paid. It is: ${runDisplay(about).label}. Write what is true now.`
          : "The message says that people were paid. Give the pay run it is about, or leave that out.",
      );
    }

    if (use === "invitation_note") {
      if (!context.may.manage) {
        throw new ToolProblem("Only owners and administrators can change the note in invitations.");
      }
      if (words.length > 600) throw new ToolProblem("A note can have at most 600 characters.");
      return {
        data: { status: "shown_to_the_person", saved: false },
        summary: "Here is a note for your invitations. Nothing changes until you confirm it.",
        proposal: {
          draft: { type: "note", body: words },
          card: (id) => ({
            kind: "message",
            id,
            use,
            title: "Note in every invitation",
            body: words,
            audience: "Everyone you invite by email",
            byEmail: true,
            reach: null,
            facts: [],
          }),
        },
      };
    }

    if (!heading) throw new ToolProblem("An announcement needs a title.");
    const reach = await context.records.reach();
    const draft: Draft = {
      type: "announcement",
      title: heading,
      body: words,
      audience,
      byEmail: by_email,
    };
    return {
      data: {
        status: "shown_to_the_person",
        posted: false,
        audience,
        people: reach?.[audience].people ?? null,
        would_get_an_email: reach?.[audience].byEmail ?? null,
      },
      summary: "Here is a draft. Nobody sees it until you post it.",
      about: { people: reach?.[audience].people ?? 0 },
      proposal: {
        draft,
        card: (id) => ({
          kind: "message",
          id,
          use,
          title: heading,
          body: words,
          audience: AUDIENCES[audience],
          byEmail: by_email,
          reach: reach && reach[audience],
          facts: about
            ? [
                `About ${about.name}, pay date ${formatDate(about.payDate)}`,
                `It is now: ${runDisplay(about).label}`,
              ]
            : [],
        }),
      },
    };
  },
});

/** Puts in the names of pay runs. People are not named in something that many people read. */
async function named(text: string, context: ToolContext): Promise<string> {
  const names = new Map<string, string>();
  for (const [, code] of text.matchAll(REFERENCE)) {
    if (code!.startsWith("person-")) {
      throw new ToolProblem("A message to many people may not name one of them.");
    }
    const record = code!.startsWith("run-")
      ? await findRun(context, code!)
      : await findSchedule(context, code!);
    names.set(code!, record.name);
  }
  return text.replace(REFERENCE, (_, code: string) => names.get(code)!);
}
