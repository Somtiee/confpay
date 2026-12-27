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
  payer's wallet has opened and compared the amount. No browser can mark one as arrived.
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

## Payments

In full: [PAYMENT_ARCHITECTURE.md](./PAYMENT_ARCHITECTURE.md).

| Threat                                       | What prevents it                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Paying someone twice                         | One live attempt per person, one payment per transaction, both by unique index; the chain is read first   |
| Paying a changed list                        | The request's hash covers it; approval and signature are for that hash, checked again at every start      |
| A page or script claiming that money arrived | Only the server settles, from the receipt and the token's event. A trigger refuses other changes of state |
| Someone signed in but not appointed          | `start_transfer` checks the appointment; the functions are closed to signed-in people altogether          |
| A forged call to the reconciling route       | A random ticket from the database, good once and for two minutes. The route can settle, and never send    |
| Reading a colleague's payments               | Row level security on attempts and their history; Zama's access control on the amounts                    |

Attempts keep who started them, which wallet sent them, when, the hash, the result and why one ended. They
hold no signature, no key and no amount. The activity log repeats this without amounts.

## The employee portal

In full: [EMPLOYEE_PORTAL.md](./EMPLOYEE_PORTAL.md).

| Threat                                       | What prevents it                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Reading a colleague's payment or payslip     | The database takes the person from the session. Someone else's id answers like one that does not exist     |
| Passing a payslip link around                | No public file exists. The PDF is made per download, for its owner's session, and is not cached            |
| Opening a colleague's or the payer's balance | Zama's access control list on chain, which no website can talk round                                       |
| Showing a figure nobody decrypted            | A refusal shows none, and drops an earlier one. Payroll records are never presented as read from the chain |
| Pay redirected by connecting a wallet        | Only a wallet proved by signature can be chosen, in a separate step, with notice, history and approval     |
| Someone looking over a shoulder              | Amounts are covered until asked for, and again on hiding, switching wallets or leaving the tab             |
| Amounts in alerts                            | Notifications have no field for one                                                                        |

## Email

In full: [docs/GMAIL.md](./docs/GMAIL.md).

| Threat                                                                  | What prevents it                                                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Someone else's Google account slipped into an organisation (OAuth CSRF) | The answer needs the state in this browser's cookie, this session, one use in ten minutes, PKCE and a matching nonce |
| Google's keys leaking                                                   | Encrypted by our server, in a schema the API does not expose. Never in a page, a log or an error                     |
| Using another organisation's mailbox                                    | The database ties each message to one organisation, and the keys open only for it                                    |
| A false "you were paid"                                                 | Only from a payment our server checked on chain, and checked again right before sending                              |
| Telling many people about one person                                    | One message per person. The code has no CC, BCC or second recipient                                                  |
| Extra headers or code through names and texts                           | Line breaks removed, addresses checked, all text escaped, links to this site only                                    |
| The same email twice                                                    | A unique key per event and person. What may have been sent is never sent again                                       |
| Claiming someone else's address                                         | Google vouches for it, or a code sent there; the code works only in the account that asked, once, for an hour        |
| Approving by email                                                      | Impossible. Links open CONFPAY, which asks for the wallet                                                            |
| Pestering a stranger                                                    | 3 emails per invitation, limits per person and day, addresses confirmed first                                        |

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

All of them, by severity: [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md). What an internal review tried and
fixed: [SECURITY_AUDIT.md](./SECURITY_AUDIT.md). The ones that matter most:

- A wallet can keep an old request open. If someone confirms it together with a new one, both pay. The page
  asks them to look before trying again, and says so if it happens; no website can stop it.
- Whoever controls the running server can read what it encrypts, and whoever operates the database can read
  names and amounts entered for payments.
- The Content Security Policy still allows scripts written into a page. There is no key rotation, and no way
  for a person to delete an account.
- A person with the right to prepare payroll can prepare a wrong one, with or without the copilot. Review
  and separate approval are there for that.
- A model may misread a request or describe a result badly. The cards show what the records say; read those
  before confirming.
- WalletConnect, when switched on, includes a package with a known denial-of-service problem in the
  visitor's own browser. See [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md#known-gaps).
