import type { ActionResult } from "@/lib/action-result";

/** Runs a server action for a form and returns the message to show when it did not work. */
export async function submitAction(action: Promise<ActionResult>): Promise<string | null> {
  try {
    const result = await action;
    // An action that redirects returns no result.
    return result && !result.ok ? result.message : null;
  } catch (error) {
    // Next.js signals the redirect by throwing; it has to pass through.
    if (error instanceof Error && "digest" in error) throw error;
    return "We could not reach CONFPAY. Check your connection.";
  }
}
