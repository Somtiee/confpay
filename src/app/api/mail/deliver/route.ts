import { deliverDue } from "@/server/mail/deliver";

/** Seconds. */
export const maxDuration = 60;

/**
 * The database calls this while emails are waiting, with a ticket it made a moment ago and that works
 * once. What is sent, and to whom, is up to the database: nothing in the request decides it.
 */
export async function POST(request: Request) {
  const ticket = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const handled = ticket ? await deliverDue(ticket) : null;
  return handled === null
    ? Response.json({ error: "ticket_refused" }, { status: 401 })
    : Response.json({ handled });
}
