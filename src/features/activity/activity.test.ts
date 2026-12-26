import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { describe as sentence, type Entry } from "./activity";

const entry = (action: string, details: Record<string, string> = {}) =>
  ({
    id: 1,
    action,
    details,
    actor_id: "a",
    subject_id: "b",
    actor_label: "Ada",
    subject_label: "Ben",
    created_at: "2026-01-01T00:00:00Z",
  }) as unknown as Entry;

it("has a sentence for every action the database records", () => {
  const sql = readdirSync("supabase/migrations")
    .map((file) => readFileSync(`supabase/migrations/${file}`, "utf8"))
    .join("\n");
  const written = [
    ...sql.matchAll(/private\.record\(\s*[\w.]+,\s*(?:case[^']*)?((?:'[a-z_.]+'[^']*?)+)/g),
  ].flatMap(([, part]) =>
    [...part!.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map(([, action]) => action!),
  );
  // Written there as 'worker.' || new_status.
  const actions = new Set([...written, "worker.active", "worker.suspended", "worker.ended"]);
  expect(actions.size).toBeGreaterThan(12);
  for (const action of actions) expect(sentence(entry(action)), action).not.toBe(action);
});

it("names what was edited without saying what it became", () => {
  expect(
    sentence(entry("worker.updated", { person: "Ben", fields: "job_title, start_date" })),
  ).toBe("Ada edited Ben: job title, start date");
});
