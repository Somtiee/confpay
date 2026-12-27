import { CircleSlash } from "lucide-react";
import type { Metadata } from "next";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { UpgradeNotice } from "@/components/workspace/upgrade-notice";
import { employerModules } from "@/config/modules";
import { AiPanel } from "@/features/copilot/ai-panel";
import { Console, type Start } from "@/features/copilot/console";
import { isTaskId } from "@/features/copilot/tasks";
import { TrailList } from "@/features/copilot/trail-list";
import { getModelProvider } from "@/server/ai";
import { requireWorkspace } from "@/server/auth/session";
import { getBriefing } from "@/server/copilot/briefing";
import { toolContext } from "@/server/copilot/context";
import { getAiPolicy, getLastConversation, getTrail } from "@/server/copilot/store";
import { databaseHas } from "@/server/supabase/upgrade";

export const metadata: Metadata = { title: employerModules.copilot.label };

const LIMITS = [
  "Approve a payroll",
  "Sign or send a payment",
  "Change roles or approval rules",
  "Open encrypted balances",
];

export default async function CopilotPage({ searchParams }: PageProps<"/app/employer/copilot">) {
  const { session, membership } = await requireWorkspace("employer");
  const { organisationId, role } = membership;
  if (!(await databaseHas("copilot_requests"))) {
    return <UpgradeNotice migration="20270101000000_copilot" />;
  }
  const { records, may } = await toolContext({ organisationId, role, conversationId: "" });
  const [signals, enabled, trail, last, asked] = await Promise.all([
    getBriefing(organisationId, records, may.prepare),
    getAiPolicy(organisationId),
    getTrail(organisationId),
    getLastConversation(organisationId, session.userId, records),
    searchParams,
  ]);
  const provider = getModelProvider();
  const owner = role === "owner";

  return (
    <Console
      organisationId={organisationId}
      name={session.profile.fullName.split(" ")[0] ?? ""}
      signals={signals}
      prepares={may.prepare}
      ai={
        provider === null
          ? {
              on: false,
              why: "No AI model is connected yet. Pick a check, or attach a file.",
            }
          : enabled
            ? { on: true }
            : {
                on: false,
                why: owner
                  ? "Turn on AI to type here. The checks work without it."
                  : "An owner can turn on AI. The checks work without it.",
              }
      }
      before={
        last && {
          id: last.id,
          names: last.names,
          jobs: last.turns.map(({ id, question, answer, answeredBy }) => ({
            key: id,
            asked: question,
            byModel: answeredBy === "model",
            fileName: null,
            steps: [],
            text: answer,
            cards: [],
            notice: null,
            state: "done" as const,
            past: true,
          })),
        }
      }
      start={startOf(asked)}
    >
      <Card className="divide-y xl:sticky xl:top-20">
        <AiPanel
          organisationId={organisationId}
          provider={
            provider && {
              company: provider.company,
              product: provider.product,
              keeps: provider.keeps,
            }
          }
          enabled={enabled}
          owner={owner}
        />
        <section aria-labelledby="copilot-limits" className="p-5 text-sm">
          <h2 id="copilot-limits" className="font-sans font-semibold">
            It can never
          </h2>
          <ul className="mt-2.5 space-y-1.5 text-muted-foreground">
            {LIMITS.map((limit) => (
              <li key={limit} className="flex items-center gap-2">
                <CircleSlash aria-hidden className="size-3.5 shrink-0" /> {limit}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="copilot-trail" className="p-5 text-sm">
          <h2 id="copilot-trail" className="font-sans font-semibold">
            What it did
          </h2>
          <TrailList entries={trail} userId={session.userId} />
        </section>
      </Card>
    </Console>
  );
}

/** What a link asks for. Anything it cannot be is as if there were none. */
function startOf({ task, run, schedule }: Awaited<PageProps<"/">["searchParams"]>): Start | null {
  if (!isTaskId(task)) return null;
  const id = z.uuid().safeParse(run ?? schedule);
  return {
    task,
    subject: id.success ? { kind: run ? "run" : "schedule", id: id.data } : null,
  };
}
