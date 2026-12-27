/** Longer than any healthy answer takes, a file of 4 MB included. */
export const PATIENCE = 10_000;

/**
 * `fetch` for Supabase that gives up. Without it, a database that has stopped answering leaves
 * every page blank for as long as the host allows, with nothing to read and nothing to press.
 */
export const patientFetch: typeof fetch = async (input, init) => {
  const limit = AbortSignal.timeout(PATIENCE);
  try {
    const signal = init?.signal ? AbortSignal.any([init.signal, limit]) : limit;
    return await fetch(input, { ...init, signal });
  } catch (error) {
    if (!limit.aborted) throw error;
    // Supabase's client asks three more times after a time-out, but not after an abort.
    throw new DOMException("Supabase did not answer in time", "AbortError");
  }
};
