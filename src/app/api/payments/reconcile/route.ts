import { reconcileDue } from "@/server/payments/reconcile";

/** Seconds. Looking for a lost transaction reads many blocks. */
export const maxDuration = 60;

/**
 * The database calls this once a minute while payments are on their way. It takes a ticket that the
 * database made a moment ago and that works once, so there is no secret to set up or to leak. All it
 * can do is read the chain and write down what is there.
 */
export async function POST(request: Request) {
  const ticket = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const looked = ticket ? await reconcileDue(ticket) : null;
  return looked === null
    ? Response.json({ error: "ticket_refused" }, { status: 401 })
    : Response.json({ looked });
}
