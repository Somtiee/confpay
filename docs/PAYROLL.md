# Payroll

Schedules prepare pay runs. People check, approve and sign them. The payment service in
[PAYMENT_ARCHITECTURE.md](../PAYMENT_ARCHITECTURE.md) sends them, one confidential transfer per person. **Nothing is ever paid
because a date has come.**

## A run

```
schedule falls due ──> preparing ──> review_required ──> approved ──> execution_queued ──> processing ──> completed
started by hand ─────> draft ──────────────┘  │             (approval)     (signature)         │
                                           rejected                                            ├──> partially_completed ──┐
                                                                                               └──> failed ───────────────┤
          cancelled, paused: from every state in which nothing is moving                        sent for approval again <─┘
```

`payroll_runs.status` has no write grant. Functions change it, and a trigger refuses any step that is not
in the diagram. From approval on it follows the payment underneath: a run is `completed` only when the
treasury has found every amount on chain and checked it.

| Step      | Who                                                    | What is checked                                                                         |
| --------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Prepare   | The database, or an owner or payroll manager           | Who is employed and in payroll. Who cannot take part is listed with the reason          |
| Review    | An owner or payroll manager                            | Every amount, wallet, bonus with a reason, changes since last time, double runs         |
| Submit    | The same                                               | Exactly the people and version on screen, their approved wallets, a registered treasury |
| Approve   | Owners, administrators; as many as plan and policy ask | Their role. A plan can insist on someone other than the sender                          |
| Authorise | A person an owner appointed, with their sign-in wallet | A signature over the list, the treasury and an expiry                                   |
| Pay       | Whoever holds the treasury wallet                      | All of the above again, for each person, and that nobody is paid twice                  |

Administrators need the switch "who else reads pay" to prepare runs, because a run shows pay.

Someone who cannot be paid can be left out with a reason, once a run has started and nothing is on its way.
They can no longer be paid in that run. A finished run is never changed. A correction is a new run that keeps a link to it. A payment cannot be
pulled back from someone's wallet.

## The scheduler

`pg_cron`, inside the database, calls `private.run_payroll_schedules()` every five minutes. No browser
and no web server take part.

- **Once per cycle.** A plan is locked while it is worked on, and `(plan_id, cycle_date)` is unique.
- **Missed time.** Cycles missed while the database was down are prepared afterwards and marked late.
  Cycles missed while a plan was paused are not.
- **One failure stops one plan.** The others go on. It is tried again five minutes later and counted.
- **It is watched.** The schedules page says when the scheduler last ran, and warns after 20 minutes.
- **It cannot read amounts.** It copies them, still encrypted, from the plan to the run.

Dates are worked out in the organisation's own time zone, working days and days off. The rules are in
`private.plan_cycles` and again in `src/features/payroll/recurrence.ts` for the preview; one test
compares the two over years of dates. A 31st becomes the last day of a shorter month. A run is due at
00:00 local time on its preparation day, also across a change of the clocks.

## Amounts

Regular pay, bonus and adjustment are encrypted together by our server (`src/server/sealed.ts`) and
bound to the person. The database cannot read a plan or a draft. When a run is submitted, its totals per
person become entered amounts in `payment_items`, as for any payment, so that they can be approved.

Totals on screen come from these records. The treasury's balance is only shown after its wallet has
signed to open it.

## Files

`import.ts` reads a CSV file in the browser. Columns are recognised and can be changed. A row must match
one person by staff number, email, wallet or name; two people with one name match nobody. Bad amounts,
the same person twice, another wallet than on record and any asset but cUSDCMock are refused. Nothing is
used until every row is fixed or taken out. The run keeps the file's name, SHA-256, row counts and
who imported it, and which people it set.

## For the execution service (Prompt 08)

`src/server/payroll/execution.ts` is the only place where payroll meets payments.

| Function                    | Does                                                                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `submitRun(runId, version)` | Opens the amounts, leaves out who is paid, seals the list into a payment request and a batch                                       |
| `getBatches(runId)`         | Each batch: execution ID, token, treasury, payees with wallets and amounts, approvals, signature, transfers and what is reconciled |

Sending uses `use-payment-sender.ts`, the same code as for one payment. It goes person by person and
stops at the first that is not paid. The token has no batch transfer, so **a run is not atomic**: some may
be paid and others not. The run then says so, and only the unpaid are submitted again, as a new batch with
its own approval and signature.

## Limits

- Preparation is automatic, payment is not. Unattended payment would need a delegation with a limit on
  the amount, which ERC-7984 does not offer.
- About 30 seconds and one wallet confirmation per person on testnet. Fine for a team, slow for hundreds.
- CONFPAY does not know any country's holidays. Taxes and hours are not worked out.
- A free Supabase project pauses after a week without use, and its scheduler with it. Cycles are caught
  up once it is back.
- Up to 200 people per plan and run.
