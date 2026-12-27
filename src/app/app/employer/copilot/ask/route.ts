import { questionSchema } from "@/features/copilot/question";
import { taskDetails } from "@/features/copilot/tasks";
import { getModelProvider } from "@/server/ai";
import { getSession } from "@/server/auth/session";
import { type Answered, answer, type Emit, runTask } from "@/server/copilot/answer";
import { toolContext } from "@/server/copilot/context";
import { around } from "@/server/copilot/instructions";
import {
  finishRequest,
  getAiPolicy,
  historyFor,
  recorderFor,
  StartRefused,
  startRequest,
} from "@/server/copilot/store";

/** Seconds. A question with several checks takes a while; after this the answer is given up on. */
export const maxDuration = 120;
const PATIENCE_MS = 100_000;
const MAX_BODY = 1_200_000;

const refuse = (status: number, message: string) => Response.json({ message }, { status });
const START_REFUSALS: Record<StartRefused["reason"], [status: number, message: string]> = {
  ai_off: [403, "An owner has to switch on the AI for your organisation first."],
  too_fast: [429, "That is a lot of questions at once. Wait a few minutes and go on."],
  daily_limit: [
    429,
    "Your organisation has reached today's limit of AI questions. The built-in checks still work.",
  ],
  not_allowed: [403, "Your role does not allow this."],
};

/**
 * Answers one question, line by line as it goes, in JSON. A plain route and not a server action,
 * because an action cannot send its answer in parts. So it checks for itself where a request is from.
 */
export async function POST(request: Request) {
  if (!isOwnPage(request)) return refuse(403, "This can only be asked from CONFPAY itself.");
  const session = await getSession();
  if (!session) return refuse(401, "You have been signed out. Sign in again to go on.");

  const body = await request.text();
  if (body.length > MAX_BODY) return refuse(413, "This file is too large. Use at most 500 rows.");
  const parsed = questionSchema.safeParse(parseJson(body));
  if (!parsed.success) return refuse(400, "This question could not be read. Reload the page.");
  const { organisationId, conversationId, ask, subject, file } = parsed.data;
  const membership = session.memberships.find(
    (one) => one.workspace === "employer" && one.organisationId === organisationId,
  );
  if (!membership) return refuse(403, "You are not part of this organisation.");

  const byModel = ask.type === "message";
  const provider = byModel ? getModelProvider() : null;
  if (byModel && !provider) {
    return refuse(503, "No AI model is connected to this site. The built-in checks still work.");
  }
  // Asked before anything is loaded for the model. The database asks it again.
  if (byModel && !(await getAiPolicy(organisationId))) return refuse(...START_REFUSALS.ai_off);

  let requestId: string;
  try {
    requestId = await startRequest(organisationId, conversationId, provider);
  } catch (error) {
    if (error instanceof StartRefused) return refuse(...START_REFUSALS[error.reason]);
    throw error;
  }

  const patience = AbortSignal.any([request.signal, AbortSignal.timeout(PATIENCE_MS)]);
  const encoder = new TextEncoder();
  const lines = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit: Emit = (event) => {
        // Whoever asked may have closed the page. What was started is still finished and recorded.
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {}
      };
      let result: Answered | null = null;
      try {
        const past = provider ? await historyFor(organisationId, conversationId) : null;
        const context = await toolContext({
          organisationId,
          role: membership.role,
          conversationId,
          file,
          said: [past?.said, ask.type === "message" ? ask.text : ""].join("\n"),
        });
        const record = recorderFor(requestId);
        if (ask.type === "task") {
          result = await runTask({ task: ask.task, subject }, context, record, emit);
        } else {
          const facts = around({
            today: await context.records.today(),
            prepares: context.may.prepare,
            readsPay: context.may.readPay,
            file: file !== null,
            subject: subject && context.references.code(subject.kind, subject.id),
          });
          result = await answer(
            {
              provider: provider!,
              history: past!.history,
              message: `${ask.text}\n\n<from_the_application>${facts}</from_the_application>`,
            },
            context,
            record,
            emit,
            patience,
          );
        }
      } catch (error) {
        console.error("[copilot] a question was not answered", {
          name: error instanceof Error ? error.name : "unknown",
        });
        emit({
          type: "end",
          answeredBy: null,
          ok: false,
          notice: "Something went wrong on our side. Nothing was changed. Try again in a moment.",
        });
      }
      await finishRequest(requestId, {
        outcome: result?.outcome ?? "failed",
        failure: result ? result.failure : "error",
        usage: result?.usage ?? { input: 0, output: 0 },
        question: ask.type === "message" ? ask.text : taskDetails(ask.task).title,
        answer: result?.text ?? "",
      }).catch(() => console.error("[copilot] a request stayed open"));
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(lines, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      // Tells proxies in between not to save it up.
      "X-Accel-Buffering": "no",
    },
  });
}

/** Browsers say where a request comes from, and a page cannot change what they say. */
function isOwnPage(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null) return site === "same-origin";
  const origin = request.headers.get("origin");
  return (
    origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get("host")
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
