import { payrollToken } from "@/blockchain/network";
import { formatTokenAmount } from "@/lib/token-amount";
import type { CycleChange } from "./compare";

/** This run against the last one of its plan: two totals to scale, and who changed. */
export function RunComparison({
  previous: { name, people },
  total,
  changes,
}: {
  previous: { name: string; people: { amount: bigint }[] };
  total: bigint;
  changes: readonly CycleChange[];
}) {
  const { symbol, decimals } = payrollToken;
  const before = people.reduce((sum, { amount }) => sum + amount, 0n);
  const most = before > total ? before : total;
  const width = (amount: bigint) =>
    most === 0n ? "0%" : `${Number((amount * 1000n) / most) / 10}%`;
  const count = (kind: CycleChange["kind"]) => changes.filter((c) => c.kind === kind).length;
  const said = [
    [count("new"), "new"],
    [count("changed"), "with another amount"],
    [count("missing"), "not in this run"],
  ] as const;
  return (
    <section aria-label="Compared with the last run" className="text-sm">
      <h2 className="font-sans font-semibold">Compared with last time</h2>
      <dl className="mt-3 space-y-2.5">
        {[
          { label: "This run", amount: total, fill: "bg-chart-1" },
          { label: name, amount: before, fill: "bg-input/60" },
        ].map(({ label, amount, fill }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
            <dt className="truncate text-muted-foreground">{label}</dt>
            <dd className="tabular-nums">
              {formatTokenAmount(amount, decimals)}{" "}
              <span className="text-xs text-muted-foreground">{symbol}</span>
            </dd>
            <span aria-hidden className="col-span-2 h-2 rounded-xs bg-muted">
              <span
                className={`block h-full rounded-xs transition-[width] duration-500 ease-out-soft ${fill}`}
                style={{ width: width(amount) }}
              />
            </span>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-muted-foreground">
        {changes.length === 0
          ? "The same people and the same amounts."
          : `${said
              .filter(([many]) => many > 0)
              .map(([many, what]) => `${many} ${what}`)
              .join(", ")}.`}
      </p>
    </section>
  );
}
