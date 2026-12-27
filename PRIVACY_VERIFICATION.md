# Privacy verification

27 December 2026, on BNB Smart Chain testnet (chain 97), with Zama's `cUSDCMock`
(`0xbD875FBC6048461f703691793049Da082CeF9e78`), real encryption, throwaway wallets and test money.

**In one sentence:** CONFPAY hides how much was paid and what a wallet holds, not who paid whom, when, or
that a payment took place. **It does not make anyone anonymous.**

## The payment that was taken apart

[`0xcf727ddf15c0429362fe5182e4ea3fd5ee77279a7c4c34b1c5ab37eb7c62f0cb`](https://testnet.bscscan.com/tx/0xcf727ddf15c0429362fe5182e4ea3fd5ee77279a7c4c34b1c5ab37eb7c62f0cb),
block 150983775, 20:39:15 UTC. It moved 250.75, which is `0xef22430` in the token's units. The amount is
written here because it is a test.

| Question                             | What was found                                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Is the amount in the transaction?    | No. Its input and all its events were searched for it in three encodings                                                |
| What stands in its place?            | Handles: 32 bytes that name an encrypted value and say nothing about it                                                 |
| Is the payer public?                 | **Yes**                                                                                                                 |
| Is the person paid public?           | **Yes**, in the token's `ConfidentialTransfer(from, to, handle)` event                                                  |
| Are time, token and fee public?      | **Yes**                                                                                                                 |
| What else do the events tell?        | That a balance was compared, reduced and increased, and which wallets may open which handle. Not the result of any step |
| Did both people get the right money? | Each opened 250.75, and both balances changed by it                                                                     |

## Who can open what

Zama's access control contract was asked about the handles of that payment:

| Encrypted value     | Payer  | Person paid | Colleague | Outsider | Everyone |
| ------------------- | ------ | ----------- | --------- | -------- | -------- |
| The amount          | Yes    | Yes         | **No**    | **No**   | **No**   |
| The payer's balance | Yes    | **No**      | **No**    | **No**   | **No**   |
| The payee's balance | **No** | Yes         | **No**    | **No**   | **No**   |

The token contract itself may use all three, which it needs for adding and subtracting. The same question about payment
`0x26ee154552eff169a433b641346ccedc0ebc2b2b4c854f6fd13e0805558f6889`, made through CONFPAY's own screens, had the same answer.

### Opening without permission

In a second run ([`0x60bdadbf…87c8`](https://testnet.bscscan.com/tx/0x60bdadbffddeb20e598e6bc44c4f942904c8d2b4665890212ddcc73af6a587c8))
each of these asked Zama's network to decrypt with their own valid signature. All were refused with `NotEntitledError`:

- the employee, for the employer's balance;
- the employer, for the employee's balance;
- a colleague, for the employee's balance and for the payment;
- an outsider, for the payment and for the employer's balance.

So employees cannot read each other's pay, and an employer cannot read what an employee holds. Refused as well,
in the earlier runs in [docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md): an encrypted amount sent by someone other than its maker,
and one with an altered proof.

## Shielding and unshielding are public

| Step                           | Transaction                                                          | Amount     |
| ------------------------------ | -------------------------------------------------------------------- | ---------- |
| Shield 600.00                  | `0x0776b7a22be8309718d7fc8b230e0844f5e2c812c44e74eb4f097edb7b70fefe` | **Public** |
| Unshield 2.00, through the app | `0x92493717e2f6f2bd7f256e8bbf3cbf16641cbf09d89c9e3d522a3853ba4d223b` | **Public** |

The app says so before either is signed. Amounts can be guessed from them: depositing exactly one payroll
the day before paying it gives away the total.

## What leaves the browser

Recorded while paying and opening amounts:

| Destination               | Why                                      | What it can see                                                               |
| ------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| CONFPAY                   | The application                          | Entered amounts, from the employer. Never an amount opened by a wallet        |
| BNB Chain's public server | Balances, transactions                   | Internet address, wallets asked about                                         |
| Zama's relayer            | Checking encrypted amounts, opening them | Internet address, wallets and handles. Not the amount of a payment or balance |
| Amazon S3, Zama's bucket  | Public keys                              | Internet address                                                              |
| A public Sepolia server   | Confirming those keys                    | Internet address                                                              |

There is no analytics and no error tracking. The Content Security Policy keeps pages from contacting
anyone else, with the exceptions in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) (L-05).

- **Logs:** the server writes codes, not amounts. The code has no `console.log`.
- **Browser storage:** nothing decrypted. Only the theme, whether someone has been here before, and the
  number of an unfinished unshield.
- **Emails, notifications and the AI provider:** no amounts from records. Requests to a stand-in for the AI
  provider were searched for names, wallets, token and schedules and had none. What someone types is sent as typed.
- **Indexers and explorers** can list every payment between two wallets. That is how a public blockchain works.

## What is not encrypted by Zama

The database. Agreed pay, drafts, payslips and documents are encrypted by our server, and whoever runs the
server could open them. Amounts sent for approval are plain records behind access rules (M-02). When the app shows a figure from the
database, it does not say that it came from the blockchain.

## Messages corrected

- The privacy policy did not say whom the browser contacts. Now it does.
- The setting for who reads pay did not say that amounts in payments are not covered. Now it does.

The public pages were read again for exaggeration. They say that addresses and times are public, that
entered salaries are in our database, that the token has an owner, and that nothing has been audited. None claims anonymity.
