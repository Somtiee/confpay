# Payment architecture

How an approved payroll becomes confidential transfers on BNB Smart Chain **testnet**, and what happens
when something goes wrong on the way. What is private is in [CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md);
real transactions are in [TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md).

There is no contract of ours. The treasury is an ordinary wallet that calls Zama's `cUSDCMock`, an
ERC-7984 token, through Zama's SDK. CONFPAY decides whether a payment may start, keeps the records and
checks the result on chain.

## From request to paid

| Step             | Who                         | What is checked                                                                 |
| ---------------- | --------------------------- | ------------------------------------------------------------------------------- |
| Prepare          | Payroll team                | Role; verified treasury; the wallet each person chose. Seals the list in a hash |
| Approve          | Owners, administrators      | The organisation's policy                                                       |
| Authorise        | Someone an owner appointed  | EIP-712 signature, single use; hash, policy, treasury and wallets again         |
| Start            | The same                    | All of that once more; no other attempt is live; notes the state of the chain   |
| Encrypt          | Their browser               | The balance covers it. Makes the encrypted input and its proof                  |
| Sign and send    | The treasury wallet         | The person confirms in their wallet                                             |
| Record           | Server                      | Receipt is final, comes from the token, names both wallets, is not older        |
| Recipient access | Server                      | Asks the ACL whether the recipient may decrypt the amount                       |
| Check            | Treasury wallet, in browser | Decrypts what moved and compares it with what is owed                           |

Only after the last step does it say **Paid**. An ERC-7984 transfer that the balance cannot cover
succeeds and moves zero, so "the transaction succeeded" proves nothing. The server cannot see the
amount and takes the payer's word for the comparison; the recipient sees for themselves what arrived.

Login wallet, owner wallet, treasury wallet and employee wallet are separate and usually different. The
screens ask for the right one by address.

## A batch is not one transaction

The token has no transfer to several people: its deployed code has no batch, no multicall. So a pay run is
a list of separate transactions, each with its own wallet confirmation, hash and result. The screens call it
that. If the third fails, the first two stay paid and the fourth is not started. Nothing ever sends the
whole list again: only people without a live or finished attempt can be paid.

```
payroll_runs ─ payroll_batches ─ payment_requests ─ payment_items ─ payment_transfers ─ payment_transfer_events
pay cycle      execution         what was approved   one person      one attempt         what happened to it
```

The receipt (block, position, fee, sender, encrypted amount) is kept with the attempt it belongs to.

## States

What the database stores about an attempt, in `payment_transfers.status`:

| Stored      | Means                                            | Can become                                                    |
| ----------- | ------------------------------------------------ | ------------------------------------------------------------- |
| `sending`   | Allowed to start; no transaction known yet       | `submitted`, `released`                                       |
| `submitted` | A hash is known                                  | `confirmed`, `failed`, `released`                             |
| `confirmed` | Final on chain. Paid once the amount is checked  | `short`                                                       |
| `short`     | Final, but another amount arrived                |                                                               |
| `failed`    | Reverted                                         |                                                               |
| `released`  | Sent nothing, as far as the chain shows          | `submitted` or `extra`, if its transaction turns up after all |
| `extra`     | Turned up although a newer attempt was under way | `submitted`, if that newer one never pays; `failed`           |

A trigger refuses every other change, whoever asks. The browser can report a hash or how far it is; it
cannot say that a payment arrived. What people read is worked out from this in
`src/features/payments/execution-state.ts`, and never stored:

| State                         | When                                                             |
| ----------------------------- | ---------------------------------------------------------------- |
| `APPROVED`                    | Approved and signed for, nothing sent                            |
| `AWAITING_WALLET`             | The treasury wallet is not connected on this device              |
| `WALLET_CONNECTED`            | It is, on the right network                                      |
| `AUTHORIZATION_VALIDATED`     | The server checked everything and started an attempt             |
| `PREPARING_ENCRYPTED_INPUT`   | The browser encrypts the amount and proves it                    |
| `AWAITING_SIGNATURE`          | The wallet was asked                                             |
| `TRANSACTION_SUBMITTED`       | The wallet gave a hash                                           |
| `CONFIRMING`                  | In a block; not final, or the amount is not checked yet          |
| `COMPLETED`                   | Final, and the treasury found the full amount moved              |
| `REJECTED`                    | An approver said no                                              |
| `SIGNATURE_CANCELLED`         | Declined in the wallet                                           |
| `FAILED`                      | Reverted, too little arrived, or given up                        |
| `PARTIALLY_COMPLETED`         | Of a batch: some paid, some not                                  |
| `TRANSACTION_REPLACED`        | Another transaction took its place in the wallet                 |
| `PENDING_RECONCILIATION`      | The wallet was asked two minutes ago and nobody knows the answer |
| `CANCELLED_BEFORE_SUBMISSION` | Cancelled before anything was sent                               |

## Before anything is sent

`getReadiness()` asks the database and the chain, and the page lists the answers: the person may pay, the
approval holds, the list is the one approved, the wallets have not changed, the token is Zama's registered
one and running, the treasury has no other transaction waiting, there is test BNB, the wallet and network
are right. It is there to explain. `start_transfer` checks all that matters again, for each person, from the
stored records; nothing is taken from the page or from the copilot. If the browser is then told another
amount or address than the page showed, it stops.

The fee is the network's own estimate for the same call without a proof, plus 200,000 gas for checking one. If the network cannot say, the page says so and does not guess.

## Never twice

1. **One live attempt per person.** A unique index in the database. Two tabs, two people or a double click:
   one starts, the others are refused.
2. **One payment per transaction.** A hash or event can settle one attempt only.
3. **Unknown is not failed.** If the wallet was asked and the answer got lost, the attempt stays open and
   blocks another. Only a decline, a missing fee or a replacement frees it at once.
4. **The chain is asked first.** "Nothing was sent" is accepted after two minutes, and only if the treasury's
   transaction count and the recipient's encrypted balance have not moved. Before each new attempt, the
   blocks since the earlier ones are searched.
5. **Old requests are expected.** A wallet can hold a request open for hours. CONFPAY asks the person to
   look, and keeps watching for a day. If an old one is confirmed before a new attempt starts, it counts as
   the payment. If both go through, the second is shown as `extra` and everyone who runs payroll is told.

Point 5 has a limit that no website can remove: if someone confirms an old request and a new one in their
wallet at the same moment, both pay. They are warned before, and it is reported after.

## Reconciliation

Three things look: the browser that sent it, anyone on the employer side with the page open, and the
database once a minute through `POST /api/payments/reconcile`. `pg_cron` calls the site only when something
is due, with a random ticket that works once and for two minutes. Without one the site answers 401.

For each attempt it reads the receipt, or searches the blocks since the start if there is no hash. A
transaction counts only if it succeeded, is final, was sent to the token, and its event names this treasury,
this recipient and nobody else's payment. It asks often at first, then every 10 minutes, then every 6 hours.
It can settle an attempt. It cannot send one, and it cannot call one paid: only the treasury's wallet can
open the amount, so the page then offers **Check the amounts**.

## When something goes wrong

| What happened                      | What CONFPAY does                                      | What the person does                           |
| ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------- |
| Declined in the wallet             | Frees it at once and stops the batch                   | Pays that person again when ready              |
| Not enough confidential balance    | Stops before the wallet is asked                       | Shields more                                   |
| Not enough test BNB                | Says so on the checklist                               | Adds a little                                  |
| Wrong wallet or network            | Asks for the right one                                 | Switches                                       |
| Wallet or tab closed midway        | Looks on chain, also with no page open                 | Nothing, or checks the amount later            |
| Pending for long                   | Keeps looking, blocks a second try                     | Waits, or speeds it up in the wallet           |
| Sped up or cancelled in the wallet | Follows the transaction that took its place            | Nothing                                        |
| Dropped by the network             | Shows it as missing, not as failed                     | Says it is gone; the chain is asked again      |
| Reverted                           | Records it; no tokens moved                            | Tries that person again                        |
| Less arrived than owed             | Says so. ERC-7984 moves zero when the balance is short | Shields more, pays that person again           |
| Encryption or decryption is down   | Stops; nothing was sent, or it was sent and not opened | Tries again; an amount can be checked any time |
| Someone cannot be paid at all      | Lets the run finish without them, with a reason        | Leaves them out, once nothing is on its way    |

## Where the code is

| File                                        | Runs in  | Does                                                            |
| ------------------------------------------- | -------- | --------------------------------------------------------------- |
| `src/blockchain/network.ts`                 | Both     | The one place for chain, contracts and token                    |
| `src/blockchain/confidential-wallet.ts`     | Browser  | Every SDK call: shield, unshield, pay, decrypt                  |
| `src/blockchain/credential-store.ts`        | Browser  | Keeps keys and opened amounts in memory only                    |
| `src/blockchain/payment-problem.ts`         | Browser  | Turns failures into words, and never guesses that nothing moved |
| `src/server/payments/request.ts`            | Server   | `preparePayment()`: the way in                                  |
| `src/server/payments/authorisation.ts`      | Server   | What the appointed wallet signs                                 |
| `src/server/payments/transfers.ts`          | Server   | Start, record, settle, check, release                           |
| `src/server/payments/readiness.ts`          | Server   | The checklist and the fee                                       |
| `src/server/payments/chain-record.ts`       | Server   | Reads the chain and decides what happened                       |
| `src/server/payments/reconcile.ts`          | Server   | Settles attempts, finds lost ones                               |
| `src/app/api/payments/reconcile/route.ts`   | Server   | Where the database's job knocks                                 |
| `src/features/payments/execution-state.ts`  | Both     | The states above, and what to advise                            |
| `src/features/payments/command-centre.tsx`  | Browser  | The Payment Command Centre, for one person or a whole run       |
| `src/features/payments/`, `features/money/` | Browser  | Screens                                                         |
| `20261228000000_confidential_payments.sql`  | Database | Requests, approvals, access                                     |
| `20270102000000_payment_execution.sql`      | Database | Attempts, their states and history, the job                     |

The server has no wallet key. The functions that record a transfer are open to the Supabase secret key
alone, and repeat the caller's rights.

## Building payroll on it

```ts
const result = await preparePayment({
  organisationId,
  reference: "December payroll",
  payees: [{ userId, amount: 250_750_000n }], // millionths
});
```

It takes any number of people, looks their wallets up itself and moves nothing. Approval, authorisation
and one transfer per person follow as above. Pay runs use it through `src/server/payroll/execution.ts`:
[PAYROLL.md](./docs/PAYROLL.md). The copilot may produce a list for a person to submit. It must not call
anything after it.

Sending without someone at the wallet, for schedules, is deliberately impossible today. It would need
a limited delegation the organisation signs for: ERC-7984 operators have an expiry but no limit on
the amount, so that alone is not enough.

## Versions

Checked on 27 December 2026. `@zama-fhe/sdk` 3.10.0 is the newest release and does the encrypting.
`@openzeppelin/confidential-contracts` 0.5.3 is used in contract tests only; both published advisories
([GHSA-hqf9-8xv5-x8xw](https://github.com/advisories/GHSA-hqf9-8xv5-x8xw), fixed in 0.3.1, and
[GHSA-29h2-jr22-frmh](https://github.com/advisories/GHSA-29h2-jr22-frmh), fixed in 0.5.2) are older than it.
They concern contracts built on the library. We deploy none, and never use the token's transfer-and-call.

## SDK notes

- `@zama-fhe/sdk` 3.10.0. `ZamaProvider` wraps only the screens that need it, because it is large.
- `token.confidentialTransfer` checks the balance first, encrypts, and returns once mined. That check
  needs the permission to decrypt, so the page asks for the signature before starting.
- `UnshieldAlreadyFinalizedError` is a success: someone else sent the second transaction. If both were sent at once, the
  later one shows as failed in the wallet, and the money has still arrived.
- The first encryption in a tab takes longest, while keys and code load.
- The public RPC refuses `eth_getLogs`, so we keep transaction hashes and read receipts.
- Browsers without cross-origin isolation encrypt on one thread. It works, a little slower.

## Limits

- One transaction and one wallet confirmation per person.
- "The full amount arrived" is what the payer's wallet found when it opened the encrypted transfer. The
  server takes its word. The recipient can open the same transfer and see for themselves.
- A smart-contract treasury is checked by balance alone, since it has no transaction count of its own.
  This has not been run with a real one.
- Not tried on a real phone. Automated live runs used a scripted browser wallet that signs and sends for real;
  the project owner has also paid someone with a real wallet extension.
- If the public RPC is down, nothing can start or be confirmed. Records stay as they are.
- A lost transaction is searched for in the 2,000 blocks after each look, so a long outage is caught up in
  steps, one per minute.
- Replacing and dropping a transaction were tested with a simulated chain. Blocks come every 0.45 seconds,
  too fast to do it on purpose on the testnet.

## Testing

| Command                    | Encryption                                        | Network               |
| -------------------------- | ------------------------------------------------- | --------------------- |
| `pnpm test`                | None: rules, states, database, a simulated wallet | None                  |
| `pnpm contracts:test`      | **Simulated**                                     | Local                 |
| `pnpm contracts:test:fork` | **Simulated**, live token code                    | Local copy of testnet |
| `pnpm check:zama`          | None: reads configuration                         | Live testnet          |
| `pnpm acceptance:testnet`  | **Real**                                          | Live testnet          |
