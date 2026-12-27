import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { canBeHeld, isEditable, RUN_STEPS, runDisplay, type RunStatus, stepOf } from "./runs";

const at = (status: RunStatus, submitted = false) => ({
  status,
  submittedAt: submitted ? "2026-12-01T00:00:00Z" : null,
});

it("tells a run to review from one that is out for approval", () => {
  expect(runDisplay(at("review_required")).label).toBe("To review");
  expect(runDisplay(at("review_required", true)).label).toBe("Awaiting approval");
});

it("keeps people and amounts fixed from the moment a run is sent on", () => {
  expect(isEditable(at("draft"))).toBe(true);
  expect(isEditable(at("rejected"))).toBe(true);
  for (const status of ["approved", "processing", "completed", "cancelled", "paused"] as const) {
    expect(isEditable(at(status)), status).toBe(false);
  }
  expect(isEditable(at("review_required", true))).toBe(false);
});

it("only moves forward along the steps", () => {
  const steps = [
    at("draft"),
    at("review_required", true),
    at("approved", true),
    at("execution_queued", true),
    at("completed", true),
  ].map(stepOf);
  expect(steps).toEqual([0, 1, 2, 3, RUN_STEPS.length]);
});

it("offers to hold a run exactly when the database lets it be held", () => {
  const sql = readFileSync("supabase/migrations/20261231000000_payroll.sql", "utf8");
  const rules = [...sql.matchAll(/when '(\w+)'\s+then array\[([^\]]+)\]/g)];
  expect(rules.length).toBeGreaterThan(8);
  for (const [, from, to] of rules) {
    expect(canBeHeld(at(from as RunStatus)), from).toBe(to!.includes("'paused'"));
  }
});
