import type { ActionResult } from "./action-result";

/**
 * Awaits a server action from the browser. A lost connection becomes a message like any other. An
 * action that redirects returns nothing.
 */
export async function submitAction<T>(
  action: Promise<ActionResult<T>>,
): Promise<ActionResult<T> | undefined> {
  try {
    return await action;
  } catch (error) {
    // Next.js signals the redirect by throwing; it has to pass through.
    if (error instanceof Error && "digest" in error) throw error;
    return { ok: false, message: "We could not reach CONFPAY. Check your connection." };
  }
}
