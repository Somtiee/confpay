# Confidential payments

How a payment gets from an organisation's treasury wallet to a person, and how to build on it. What is
private is in [CONFIDENTIALITY.md](./CONFIDENTIALITY.md).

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

## States of one transfer

`sending` → `submitted` → `confirmed`, then checked. Or `short` (less arrived than owed), `failed`
(reverted) or `released` (nothing was sent). A person can have one live transfer per payment, enforced
by a unique index, so two tabs cannot pay twice. One transaction can settle one payment only.

When something goes wrong:

- **Declined in the wallet, or no test BNB:** released at once; it can be sent again.
- **The tab closed while sending:** the page asks what the wallet did. It accepts a transaction hash only
  if the chain shows this very payment, and "nothing was sent" only if the chain agrees.
- **Closed after sending:** whoever opens the page next picks it up.
- **Changed your mind after authorising:** the payment can be cancelled in CONFPAY for as long as nothing
  is being sent or was sent for it. Cancelling and sending hold the same row, so only the first goes through.
- **Cancelled or sped up in the wallet:** followed to the transaction that replaced it.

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
| `src/server/payments/chain-record.ts`       | Server   | Reads the chain and decides what happened                       |
| `src/features/payments/`, `features/money/` | Browser  | Screens                                                         |
| `20261228000000_confidential_payments.sql`  | Database | Rules, states and access                                        |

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
[PAYROLL.md](./PAYROLL.md). The copilot may produce a list for a person to submit. It must not call
anything after it.

Sending without someone at the wallet, for schedules, is deliberately impossible today. It would need
a limited delegation the organisation signs for: ERC-7984 operators have an expiry but no limit on
the amount, so that alone is not enough.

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

- One transaction per person. The token has no batch transfer, so a pay run is not atomic.
- A smart-contract treasury is checked by balance alone, since it has no transaction count of its own.
  This has not been run with a real one.
- Not tried on a real phone. Automated live runs used a scripted browser wallet that signs and sends for real;
  the project owner has also paid someone with a real wallet extension.
- If the public RPC is down, nothing can start or be confirmed. Records stay as they are.

## Testing

| Command                    | Encryption                     | Network               |
| -------------------------- | ------------------------------ | --------------------- |
| `pnpm test`                | None: rules, states, database  | None                  |
| `pnpm contracts:test`      | **Simulated**                  | Local                 |
| `pnpm contracts:test:fork` | **Simulated**, live token code | Local copy of testnet |
| `pnpm check:zama`          | None: reads configuration      | Live testnet          |
| `pnpm acceptance:testnet`  | **Real**                       | Live testnet          |
