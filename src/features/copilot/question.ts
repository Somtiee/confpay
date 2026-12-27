import { z } from "zod";
import { isTaskId, type TaskId } from "./tasks";

export const MAX_QUESTION = 2000;
/** Enough for 500 rows with room to spare. */
export const MAX_FILE = 300_000;

/** What the browser sends. Who is asking, and what they may see, is not in it. */
export const questionSchema = z.object({
  organisationId: z.uuid(),
  conversationId: z.uuid(),
  ask: z.discriminatedUnion("type", [
    z.object({ type: z.literal("message"), text: z.string().trim().min(1).max(MAX_QUESTION) }),
    z.object({
      type: z.literal("task"),
      task: z.custom<TaskId>(isTaskId),
    }),
  ]),
  subject: z
    .object({ kind: z.enum(["run", "schedule"]), id: z.uuid() })
    .nullable()
    .default(null),
  file: z
    .object({ name: z.string().trim().min(1).max(200), text: z.string().min(1).max(MAX_FILE) })
    .nullable()
    .default(null),
});
export type Question = z.input<typeof questionSchema>;
