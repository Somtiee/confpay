"use client";

import { ChevronLeft, ChevronRight, ListFilter, SearchX } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { payrollToken } from "@/blockchain/network";
import { ConfidentialAmount } from "@/components/product/confidential-amount";
import { Avatar } from "@/components/product/person";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { StatusBadge } from "@/components/ui/status-badge";
import { useHideWhenAway } from "@/features/money/use-hide-when-away";
import { shortAddress } from "@/lib/address";
import { formatDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { ReceivedPayment } from "./queries";
import { filterPayments, paymentKindLabel, type PaymentFilter, RECEIVED, SORTS } from "./received";
import { OpenAmounts, useAmounts } from "./received-payments";

const { symbol, decimals } = payrollToken;
const PAGE = 10;

const optionsOf = <T extends string>(values: readonly T[], label: (value: T) => string) =>
  [...new Set(values)].map((value) => ({ value, label: label(value) }));

/** Everything someone has been paid, to filter, sort and open. */
export function PaymentCentre({
  payments,
  employers,
  current,
}: {
  payments: readonly ReceivedPayment[];
  /** Everyone who pays them, for the names. */
  employers: readonly { id: string; name: string }[];
  /** The employer whose portal is open. */
  current: string;
}) {
  const everything: PaymentFilter = {
    organisation: current,
    state: "",
    kind: "",
    from: "",
    to: "",
    sort: "newest",
  };
  const [filter, setFilter] = useState(everything);
  const [page, setPage] = useState(0);
  const [filtering, setFiltering] = useState(false);
  const [open, setOpen] = useState(false);
  useHideWhenAway(open, () => setOpen(false));
  const filtersId = useId();

  const change = (part: Partial<PaymentFilter>) => {
    setFilter((before) => ({ ...before, ...part }));
    setPage(0);
  };
  const nameOf = (id: string) =>
    employers.find((employer) => employer.id === id)?.name ?? "A former employer";
  const found = filterPayments(payments, filter);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const shown = found.slice(page * PAGE, (page + 1) * PAGE);
  const { values, problem } = useAmounts(shown, open);
  const used = [filter.state, filter.kind, filter.from, filter.to].filter(Boolean).length;
  const several = filter.organisation === "";
  const wallets = [...new Set(shown.map(({ to }) => to.toLowerCase()))];

  return (
    <Card>
      <div className="flex flex-col gap-4 border-b p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          {employers.length > 1 ? (
            <div className="min-w-0 flex-1 basis-56">
              <NativeSelect
                label="Employer"
                placeholder="All employers, one after another"
                options={employers.map(({ id, name }) => ({ value: id, label: name }))}
                value={filter.organisation}
                onChange={(event) => change({ organisation: event.target.value })}
              />
            </div>
          ) : null}
          <Button
            variant="outline"
            aria-expanded={filtering}
            aria-controls={filtersId}
            onClick={() => setFiltering(!filtering)}
          >
            <ListFilter aria-hidden /> Filter and sort{used > 0 ? ` (${used})` : ""}
          </Button>
        </div>
        <div
          id={filtersId}
          hidden={!filtering}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <NativeSelect
            label="Status"
            placeholder="Any status"
            options={optionsOf(
              payments.map(({ state }) => state),
              (state) => RECEIVED[state].label,
            )}
            value={filter.state}
            onChange={(event) => change({ state: event.target.value })}
          />
          <NativeSelect
            label="Type"
            placeholder="Any type"
            options={optionsOf(
              payments.map(({ kind }) => kind),
              paymentKindLabel,
            )}
            value={filter.kind}
            onChange={(event) => change({ kind: event.target.value })}
          />
          <Field
            label="From"
            type="date"
            max={filter.to || undefined}
            value={filter.from}
            onChange={(event) => change({ from: event.target.value })}
          />
          <Field
            label="To"
            type="date"
            min={filter.from || undefined}
            value={filter.to}
            onChange={(event) => change({ to: event.target.value })}
          />
          <NativeSelect
            label="Order"
            placeholder="Newest first"
            options={SORTS.slice(1)}
            value={filter.sort === "newest" ? "" : filter.sort}
            onChange={(event) =>
              change({ sort: (event.target.value || "newest") as PaymentFilter["sort"] })
            }
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No payment matches"
          action={
            <Button variant="outline" onClick={() => change(everything)}>
              Clear the filters
            </Button>
          }
        >
          <p>Try other dates, or another status.</p>
        </EmptyState>
      ) : (
        <>
          <div className="border-b px-4 py-4 sm:px-5">
            <OpenAmounts wallet={shown[0]!.to} open={open} onChange={setOpen} />
            {wallets.length > 1 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                These went to {wallets.length} of your wallets:{" "}
                {wallets.map((wallet) => shortAddress(wallet)).join(", ")}. Each opens its own.
              </p>
            ) : null}
            {problem ? (
              <Alert role="alert" variant="danger" className="mt-4">
                <p className="font-medium">{problem.title}</p>
                <p>{problem.description}</p>
              </Alert>
            ) : null}
          </div>
          <ul aria-label="Payments">
            {shown.map((payment, index) => {
              const { id, organisationId, reference, kind, state, at } = payment;
              const first = several && shown[index - 1]?.organisationId !== organisationId;
              return (
                <li key={id} className="border-b last:border-b-0">
                  {first ? (
                    <h2 className="flex items-center gap-3 border-b bg-subtle px-4 py-3 font-sans text-sm font-semibold sm:px-5">
                      <Avatar name={nameOf(organisationId)} /> {nameOf(organisationId)}
                    </h2>
                  ) : null}
                  <Link
                    href={`/app/employee/payments/${id}`}
                    className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-4 text-sm transition-colors hover:bg-muted/60 sm:grid-cols-[1fr_auto_10rem_1rem] sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{reference}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDate(at)} · {paymentKindLabel(kind)} · {nameOf(organisationId)}
                      </span>
                    </span>
                    <span className="justify-self-end">
                      <StatusBadge tone={RECEIVED[state].tone}>{RECEIVED[state].label}</StatusBadge>
                    </span>
                    <span className="max-sm:col-span-2 sm:justify-self-end">
                      <ConfidentialAmount
                        value={values[index]!}
                        symbol={symbol}
                        decimals={decimals}
                        className="font-semibold"
                      />
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 max-sm:hidden"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div
        className={cn(
          "flex items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:px-5",
          found.length === 0 && "hidden",
        )}
      >
        <p aria-live="polite">
          {page * PAGE + 1} to {page * PAGE + shown.length} of {found.length}
        </p>
        {pages > 1 ? (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous page"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next page"
              disabled={page + 1 >= pages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
