export type CycleChange =
  | { workerId: string; kind: "new" }
  /** Paid last time and missing now. */
  | { workerId: string; kind: "missing"; previous: bigint }
  /** Whole percent, negative when the amount went down. */
  | { workerId: string; kind: "changed"; percent: number; unusual: boolean };

/** Compares two cycles, person by person. A move of `threshold` percent or more is unusual. */
export function compareCycles(
  current: ReadonlyMap<string, bigint>,
  previous: ReadonlyMap<string, bigint>,
  threshold = 25,
): CycleChange[] {
  const changes: CycleChange[] = [];
  for (const [workerId, amount] of current) {
    const before = previous.get(workerId);
    if (before === undefined || before === 0n) {
      changes.push({ workerId, kind: "new" });
    } else if (before !== amount) {
      // Whole percent, worked out in integers: amounts do not fit in a `number`.
      const percent = Number(((amount - before) * 100n) / before);
      changes.push({
        workerId,
        kind: "changed",
        percent,
        unusual: Math.abs(percent) >= threshold,
      });
    }
  }
  for (const [workerId, amount] of previous) {
    if (!current.has(workerId)) changes.push({ workerId, kind: "missing", previous: amount });
  }
  return changes;
}
