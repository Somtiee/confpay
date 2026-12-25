"use client";

import { useState } from "react";
import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "./button";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"] as const;

type Datum = { label: string; values: readonly number[] };

/**
 * Stacked columns, up to three series, always in the same colour order. `sealed` draws every column
 * alike, so the shape of the chart does not give away what the numbers would have.
 */
export function BarChart({
  title,
  series,
  data,
  format,
  formatAxis,
  sealed = false,
}: {
  title: string;
  series: readonly string[];
  data: readonly Datum[];
  format: (value: number) => string;
  formatAxis: (value: number) => string;
  sealed?: boolean;
}) {
  const [asTable, setAsTable] = useState(false);

  return (
    <figure className="flex h-full flex-col">
      <figcaption className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium">{title}</span>
        {sealed ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="-mr-2 text-muted-foreground"
            aria-pressed={asTable}
            onClick={() => setAsTable(!asTable)}
          >
            {asTable ? "Show chart" : "Show table"}
          </Button>
        )}
      </figcaption>
      {!sealed && series.length > 1 ? (
        <ul className="flex gap-4 text-xs text-muted-foreground">
          {series.map((name, index) => (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-2.5 rounded-xs"
                style={{ background: COLORS[index] }}
              />
              {name}
            </li>
          ))}
        </ul>
      ) : null}
      {asTable && !sealed ? (
        <table className="mt-3 w-full text-right text-sm tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-1.5 text-left font-medium">
                Period
              </th>
              {series.map((name) => (
                <th key={name} scope="col" className="py-1.5 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map(({ label, values }) => (
              <tr key={label}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  {label}
                </th>
                {values.map((value, index) => (
                  <td key={series[index]}>{format(value)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : sealed ? (
        <div
          role="img"
          aria-label={`${title}: encrypted`}
          className="mt-3 flex min-h-44 flex-1 items-end justify-around gap-2"
        >
          {data.map(({ label }) => (
            <div key={label} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="h-28 w-full max-w-6 animate-enter rounded-t-xs bg-sealed" />
              <span className="text-xs text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3 min-h-44 flex-1 text-xs">
          <ResponsiveContainer width="100%" height="100%" minHeight={176}>
            <RechartsBarChart
              data={data.map((datum) => ({ ...datum }))}
              margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: "var(--muted-foreground)" }}
              />
              <YAxis
                width={36}
                tickLine={false}
                axisLine={false}
                tickCount={4}
                tickFormatter={formatAxis}
                tick={{ fill: "var(--muted-foreground)" }}
              />
              <Tooltip
                cursor={{ fill: "var(--muted)", stroke: "none" }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="rounded-sm border bg-raised px-3 py-2 shadow-raised">
                      <p className="text-muted-foreground">{label}</p>
                      {payload.map((item, index) => (
                        <p key={String(item.name)} className="mt-1 flex items-center gap-2">
                          <span
                            aria-hidden
                            className="h-0.5 w-3"
                            style={{ background: COLORS[index] }}
                          />
                          <span className="font-medium tabular-nums">
                            {format(Number(item.value))}
                          </span>
                          <span className="text-muted-foreground">{item.name}</span>
                        </p>
                      ))}
                    </div>
                  ) : null
                }
              />
              {series.map((name, index) => (
                <Bar
                  key={name}
                  name={name}
                  dataKey={(datum: Datum) => datum.values[index]}
                  stackId="total"
                  fill={COLORS[index]}
                  stroke="var(--surface)"
                  strokeWidth={index === 0 ? 0 : 2}
                  maxBarSize={24}
                  radius={index === series.length - 1 ? [4, 4, 0, 0] : 0}
                  animationDuration={600}
                />
              ))}
            </RechartsBarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}
