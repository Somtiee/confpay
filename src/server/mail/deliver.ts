import "server-only";
import { sendMessage } from "@/server/google/gmail";
import { openMailSecret } from "@/server/sealed";
import { supabaseAdmin } from "@/server/supabase/admin";
import type { LetterFacts } from "@/server/supabase/database.types";
import { compose } from "./compose";
import { accessTo, mailConfigured, reportBroken } from "./connection";
import { render } from "./layout";
import { buildMessage } from "./message";

/*
 * Sends what is waiting in the database's queue. The database decides what may go out and to whom,
 * and asks itself again for each message right before it does. Two workers never get the same one.
 * Whatever may have been sent is never sent again.
 */

/** Mailboxes to work on at once. Within one, messages go out one after the other. */
const SIDE_BY_SIDE = 4;

/** What a link that checks an address is sealed with while it waits in the queue. */
export const ADDRESS_CHECK = "address-check";

function write(facts: LetterFacts, organisationId: string, from: string) {
  const { token: sealed } = facts.details;
  const token = sealed && openMailSecret(ADDRESS_CHECK, sealed);
  const letter = compose(facts, { organisationId, ...(token && { token }) });
  return buildMessage({
    ...render(letter),
    from: { name: `${facts.organisation} via CONFPAY`, address: from },
    to: { name: facts.name, address: facts.to },
  });
}

/** Sends one message. False if this mailbox should be left alone for now. */
async function sendOne(messageId: string, organisationId: string): Promise<boolean> {
  const database = supabaseAdmin();
  let access = await accessTo(organisationId);
  if (access.state !== "ready") return false;

  const { data: facts, error } = await database.rpc("start_mail", { target_message: messageId });
  if (error) throw new Error("Could not start a message", { cause: error });
  // Not wanted or not true any more, or someone else has it.
  if (!facts) return true;

  const finish = async (
    result: "sent" | "retry" | "failed" | "unclear",
    details: { error?: string; accepted_as?: string; wait_seconds?: number } = {},
  ) => {
    const ended = await database.rpc("finish_mail", {
      target_message: messageId,
      result,
      ...details,
    });
    if (ended.error) console.error("[mail] a result was not noted", { code: ended.error.code });
  };

  let message: Buffer;
  try {
    message = write(facts, organisationId, access.address);
  } catch {
    console.error("[mail] a message could not be written", { kind: facts.kind });
    await finish("failed", { error: "unwritten" });
    return true;
  }

  let sent = await sendMessage(access.accessToken, message);
  if (sent.result === "token") {
    access = await accessTo(organisationId, { fresh: true });
    if (access.state !== "ready") {
      // It was refused before anything was sent, so it can wait for the mailbox to work again.
      await database.rpc("release_mail", { target_message: messageId });
      return false;
    }
    sent = await sendMessage(access.accessToken, message);
  }

  switch (sent.result) {
    case "sent":
      await finish("sent", { accepted_as: sent.id });
      return true;
    case "token":
    case "not_allowed":
      await reportBroken(
        organisationId,
        access.sealedRefresh,
        sent.result === "token" ? "revoked" : sent.because,
      );
      await database.rpc("release_mail", { target_message: messageId });
      return false;
    case "pause":
      console.warn("[mail] Google asked for a break", { reason: sent.reason });
      await database.rpc("pause_mail", {
        target_organisation: organisationId,
        until: new Date(Date.now() + sent.seconds * 1000).toISOString(),
      });
      await finish("retry", { error: sent.reason, wait_seconds: sent.seconds });
      return false;
    case "retry":
      await finish("retry", { error: sent.reason });
      return true;
    case "refused":
      await finish("failed", { error: sent.reason });
      return true;
    case "unclear":
      await finish("unclear", { error: "no_answer" });
      return true;
  }
}

/** Works through the queue until it is empty or time is up. Returns how many were looked at. */
export async function deliverMail({ seconds = 40 } = {}): Promise<number> {
  if (!mailConfigured) return 0;
  const until = Date.now() + seconds * 1000;
  let handled = 0;
  while (Date.now() < until) {
    const { data, error } = await supabaseAdmin().rpc("claim_mail", { how_many: 60 });
    if (error) throw new Error("Could not look at the queue", { cause: error });
    if (data.length === 0) break;
    const boxes = [...new Set(data.map(({ organisation_id }) => organisation_id))];
    const work = async () => {
      for (let box = boxes.shift(); box; box = boxes.shift()) {
        const organisationId = box;
        const messages = data.filter(({ organisation_id }) => organisation_id === organisationId);
        for (const { message_id } of messages) {
          // What is left was only borrowed. It is handed out again in two minutes.
          if (Date.now() >= until) return;
          handled++;
          try {
            if (!(await sendOne(message_id, organisationId))) break;
          } catch (failure) {
            console.error("[mail] a message was not sent", {
              name: failure instanceof Error ? failure.message : "unknown",
            });
          }
        }
      }
    };
    await Promise.all(Array.from({ length: SIDE_BY_SIDE }, work));
  }
  return handled;
}

/** After something that puts an email in the queue, so that it leaves now. The database would ask
 *  within a minute anyway, so a failure here is not one. */
export async function deliverSoon() {
  await deliverMail({ seconds: 20 }).catch((error: unknown) => {
    console.error("[mail] sending right away failed", {
      name: error instanceof Error ? error.message : "unknown",
    });
  });
}

/** Asks Google whether mailboxes nobody has used for a while still work. */
export async function checkMailboxes() {
  if (!mailConfigured) return;
  const { data, error } = await supabaseAdmin().rpc("claim_mail_checks", { how_many: 5 });
  if (error) throw new Error("Could not look for mailboxes to check", { cause: error });
  await Promise.all(data.map((organisationId) => accessTo(organisationId, { fresh: true })));
}

/** What the database calls once a minute while something is waiting. Null: that ticket is no good. */
export async function deliverDue(ticket: string): Promise<number | null> {
  const { error } = await supabaseAdmin().rpc("accept_mail_ticket", { given_ticket: ticket });
  if (error?.message === "ticket_refused") return null;
  if (error) throw new Error("Could not check a ticket", { cause: error });
  const handled = await deliverMail();
  await checkMailboxes();
  return handled;
}
