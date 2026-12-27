# Data classification

What CONFPAY keeps, how sensitive it is, how it is protected and who can read it. Three kinds of
protection are in use and they are not the same thing:

- **Encrypted on chain (Zama FHE).** Payment amounts and token balances. CONFPAY cannot read them.
- **Encrypted by our server.** Agreed pay and documents. Ordinary encryption (AES-256-GCM) with a key
  the server holds. It protects against a leaked database or backup, a curious database operator and a
  faulty access rule. It does **not** protect against whoever runs the server.
- **Ordinary records.** Everything else. Encrypted in transit and on the host's disks, and guarded by
  row level security. Whoever operates the database can read them.

So: the database is not "FHE-encrypted". Only what is on chain is.

## Classes

| Class                          | What                                                                                                             | Where                                   | Protection                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------- |
| A. Personal identity           | Name, country, contact email, sign-in wallets, identity and tax documents                                        | Postgres; files in Storage              | Row level security; files encrypted                        |
| B. Employment                  | Classification, job, department, dates, status, staff number, contracts                                          | Postgres; files in Storage              | Row level security; files encrypted                        |
| C. Off-chain payroll           | Agreed pay, amounts in schedules and pay runs, payslips, statements                                              | Postgres (ciphertext); Storage          | Encrypted by our server, then access rules                 |
|                                | Amounts entered for a payment                                                                                    | `payment_items`                         | Row level security only                                    |
|                                | Conversations with the copilot, and drafts it proposed                                                           | `copilot_messages`, `copilot_proposals` | Encrypted by our server, then access rules                 |
|                                | Keys to an organisation's Gmail account                                                                          | Private schema in Postgres              | Encrypted by our server; no signed-in person can read them |
| D. Encrypted blockchain amount | What was transferred, every balance                                                                              | BNB Smart Chain, as Zama ciphertext     | FHE; opened only by a wallet the token allows              |
| E. Public blockchain metadata  | Payer and recipient addresses, time, token, that it was a confidential transfer, shielded and unshielded amounts | BNB Smart Chain                         | None. Anyone can read it, for good                         |
| F. Decrypted payment           | An amount opened by the treasury or by the person paid                                                           | That browser tab's memory               | Never sent to us or stored; gone on reload                 |

**Why entered amounts are not encrypted by our server.** The owner decided that they live in Postgres
(see [ARCHITECTURE.md](../ARCHITECTURE.md#privacy-model)). Approving a payment compares and hashes them
inside the database. They are the one place where a figure stands in plain text, and they are not copied
to any other. Amounts in a schedule or an unsent run are encrypted. Sending a run for approval turns
each person's total into an entered amount. Agreed pay is a separate record of what was promised, not a copy of a payment.

## Who can read what

| Data                                                      | The person       | Owner | Payroll manager | Administrator  | Auditor        | Colleagues, other organisations |
| --------------------------------------------------------- | ---------------- | ----- | --------------- | -------------- | -------------- | ------------------------------- |
| Employment record                                         | Own              | Yes   | Yes             | Yes            | Yes            | No                              |
| Edit employment records                                   | No               | Yes   | Yes             | Yes            | No             | No                              |
| Agreed pay (what was promised)                            | No               | Yes   | Yes             | If switched on | If switched on | No                              |
| Schedules and unsent pay runs                             | Own dates only   | Yes   | Yes             | If switched on | If switched on | No                              |
| Payslips CONFPAY makes                                    | Own              | No    | No              | No             | No             | No                              |
| Payslips, statements uploaded                             | Own, when shared | Yes   | Yes             | If switched on | If switched on | No                              |
| Contracts, identity, tax, other                           | Own, when shared | Yes   | Yes             | Yes            | No             | No                              |
| Amounts entered for payments                              | Own, on request  | Yes   | Yes             | Yes            | Yes            | No                              |
| Pay wallet and its history                                | Own              | Yes   | Yes             | Yes            | Yes            | No                              |
| Treasury address in CONFPAY                               | Not returned     | Yes   | Yes             | Yes            | Yes            | No                              |
| Other sign-in wallets, sessions                           | Own              | No    | No              | No             | No             | No                              |
| Own copilot conversations                                 | Own              | Own   | Own             | Own            | Own            | No                              |
| What the copilot did, in counts                           | No               | Yes   | Own             | Yes            | Yes            | No                              |
| Activity log                                              | No               | Yes   | No              | Yes            | Yes            | No                              |
| Emails sent: kind, person or part of the address, outcome | No               | Yes   | No              | Yes            | No             | No                              |

"If switched on" is an owner's choice under Settings > Privacy and alerts. Nobody but an owner can change
their own employment record or agreed pay, whatever their role.

**The treasury address.** Someone who was paid sees which wallet paid them, with that payment. It is public:
every payment on BNB Chain names the wallet that sent it. Lists and other pages for employees leave it out.

**A payslip** holds the same amounts as the payment it is about, encrypted by our server. Employers see those in
the pay run, not through the payslip.

## How the server's encryption works

`src/server/sealed.ts`. AES-256-GCM with a random nonce. The keys for pay, documents, the copilot and mail are derived
from `DATA_ENCRYPTION_KEY` (HKDF-SHA-256), which lives in the host's settings and never in the
repository, the database or the browser.

- The record's own ID is bound into each ciphertext, so one person's sealed pay copied onto another's
  record does not open.
- Amounts are padded to one length, so the size of the ciphertext gives nothing away.
- `compensation.sealed_amount` has no read grant. It comes only through `open_compensation`, which checks
  the caller and writes to the activity log (at most once an hour per person and record).
- Files go to a private bucket without access rules. Downloads pass through
  `/app/documents/[version]`, which asks the database first, sends them as attachments and forbids
  caching. A file is accepted for what it contains: PDF, PNG or JPEG, up to 4 MB.
- Without a key, these features are switched off and conversations are not kept. Nothing falls back to plain text.

**If the key is lost or changed, everything it encrypted is lost.** There is no key rotation yet.

## Where sensitive values do not go

- **Logs.** The server logs error codes, not values. The activity log says _that_ pay was changed or
  which fields were edited, never what they are.
- **Notifications.** A reference, a name or a title; never an amount.
- **The AI provider.** Names, addresses, amounts and file contents from the records are not sent. What a
  person types is, once an owner has turned AI on ([AI_ARCHITECTURE.md](../AI_ARCHITECTURE.md)).
- **Emails.** Neither amounts nor payslips, and nobody else's name. They say that something happened and link here.
- **Analytics and error tracking.** There are none.
- **The page itself.** Agreed pay is not in the HTML. It is fetched when someone presses Open.
- **Exports.** The directory's export and the import preview are made in the browser and hold no pay from
  the database.

## How long

- A record of someone who never joined can be deleted, with its documents.
- Ending an employment leaves the person their payslips and documents. Removing their access closes the
  portal. The record stays with the employer, who may be obliged to keep it. **There are no automatic retention limits**, and no
  way yet for a person to delete their account.
- Copilot conversations are deleted after 30 days or when asked, proposals after a day, and the record of what
  it did after a year.
- The list of emails is deleted after 90 days. We keep no copy of their text; the connected account has one in its Sent folder.
- Activity log entries cannot be edited or deleted through CONFPAY.

## Not covered

Agreed pay and documents are readable by whoever controls the running server, and names, jobs and entered
amounts by whoever operates the database. End-to-end encryption between employer and employee would close
that. It would also mean that a lost wallet loses the documents, and is not built.
