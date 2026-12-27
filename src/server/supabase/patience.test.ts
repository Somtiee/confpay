import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { PATIENCE, patientFetch } from "./patience";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("gives up on a database that does not answer, once, and says so", async () => {
  // The clock of AbortSignal.timeout cannot be moved, so a signal of our own takes its place.
  const limit = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
  const silent = vi.fn(
    (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
      }),
  );
  vi.stubGlobal("fetch", silent);

  const supabase = createClient("https://example.supabase.co", "key", {
    auth: { persistSession: false },
    global: { fetch: patientFetch },
  });
  const asked = supabase.from("profiles").select("id");
  setTimeout(() => limit.abort(new DOMException("late", "TimeoutError")), 5);
  const { data, error } = await asked;

  expect(data).toBeNull();
  expect(error?.message).toMatch(/did not answer in time/);
  expect(silent).toHaveBeenCalledTimes(1);
  expect(timeout).toHaveBeenCalledWith(PATIENCE);
});

it("passes on an answer, and any other failure as it is", async () => {
  vi.stubGlobal("fetch", async () => new Response("fine"));
  expect(await (await patientFetch("https://example.com")).text()).toBe("fine");
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no network")));
  await expect(patientFetch("https://example.com")).rejects.toThrow("no network");
});
