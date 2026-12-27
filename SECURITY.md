# Security

What protects CONFPAY and what does not. **It runs on BNB Smart Chain testnet with money that has no
value, has not been audited, and must not pay real salaries.**

Found a problem? Open an issue that says so **without the details**, and the owner will arrange a private way to
send them.

## Rules everything follows

- **The database decides.** Row level security and checked functions in Postgres enforce who reads and
  changes what. Pages and server actions check too; hiding a button is never the protection.
- **A wallet says who, not what.** Signing in proves control of a wallet. Rights come from roles that an
  owner gave, in one organisation.
- **Four separate rights.** Preparing a payroll, approving it, signing the authorisation and holding the
  treasury wallet. An owner can require different people for the first two.
- **No keys here.** CONFPAY never asks for or stores a private key or recovery phrase. People sign in their
  own wallets.
- **Paid means checked.** A payment is called paid only after the transaction is confirmed on chain and the
  payer's wallet has opened and compared the amount.
- **Secrets stay on the server.** Database, encryption and AI keys are environment variables of the host,
  read in `src/env/server.ts`, which cannot be imported into browser code.

## The AI copilot

A model is treated as an outsider that can be wrong or be tricked. In full:
[AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md).

| It must never                            | What prevents it                                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Approve, sign or pay                     | No such tool exists; a test fails if its code imports what does. Approvals need a session, signatures a wallet |
| Save a payroll by itself                 | Its tool only stores a proposal. Saving is a server action behind a button, with the person's session          |
| Get past a role                          | Tools run as the person who asked. The database checks each read and each save again                           |
| Reach another organisation               | The organisation is taken from the session's memberships. Row level security applies to every query            |
| Learn or leak salaries, names, wallets   | They are not in what it is given. Tested for each tool                                                         |
| Follow orders hidden in a file or name   | It gets row numbers and codes, not the text                                                                    |
| Invent an amount                         | An amount is refused unless the person typed it                                                                |
| Say something was done that was not      | Cards and notices about results are written by the application. "Saved" shows only after the save              |
| Change roles, policies or its own access | No such tool. Only an owner can turn AI on, by a function in the database                                      |
| Open encrypted balances                  | Decryption needs a wallet's signature in a browser. The server cannot do it                                    |
| Run up costs                             | Limits per person and organisation in the database, and per question in the server                             |

What a person types to the copilot goes to the AI provider if AI is on. It says so before an owner turns it
on. If someone types a name and a salary, the provider gets them.

## Requests

- Server actions accept only requests from the site itself (Next.js compares origins). The copilot's
  endpoint is an ordinary route, so it makes that check itself.
- Session cookies are `HttpOnly`, `Secure` and `SameSite=Lax`. Every session can be ended.
- Everything sent by a browser is parsed with a schema before use. Expected failures get a message;
  anything else a reference and no details.
- Text from a model is shown as text. Only bold, lists and known names are formatted: no HTML and no links
  of its own.

## Sensitive data

[docs/DATA_CLASSIFICATION.md](./docs/DATA_CLASSIFICATION.md) lists every kind, its protection and who reads
it. [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md) has the threat model for payments, and what is
public on a blockchain whatever we do. Logs hold codes and no values.

## Known limits

- Whoever controls the running server can read what it encrypts, and whoever operates the database can read
  names and amounts entered for payments.
- There is no Content Security Policy yet, no key rotation, and no way for a person to delete an account.
- A person with the right to prepare payroll can prepare a wrong one, with or without the copilot. Review
  and separate approval are there for that.
- A model may misread a request or describe a result badly. The cards show what the records say; read those
  before confirming.
- WalletConnect, when switched on, includes a package with a known denial-of-service problem in the
  visitor's own browser. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md#known-gaps).
