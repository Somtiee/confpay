# Security audit

27 December 2026, covering everything built in Prompts 01 to 10, at commit `c79a5e7`, with fixes in `a7ee620`
and, for A-11, in the commit after the reports.

**This is an internal review, done with the same AI assistant that wrote the code. It is not an
independent or formal third-party audit, and none has been done.** CONFPAY runs on BNB Smart Chain testnet
with tokens that have no value. Do not use it for real salaries.

Related: [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md), [QA_REPORT.md](./QA_REPORT.md),
[KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md). How the protection works: [SECURITY.md](./SECURITY.md).

## Result

| Severity      | Found | Fixed | Open                                                 |
| ------------- | ----- | ----- | ---------------------------------------------------- |
| Critical      | 0     | -     | 0                                                    |
| High          | 1     | 1     | 0                                                    |
| Medium        | 6     | 3     | 3, in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) |
| Low           | 14    | 6     | 8, in the same place                                 |
| Informational | 5     | 1     | 4, in the same place                                 |

No way was found to read another organisation's data, to pay without the treasury wallet, or to decrypt an
amount without being entitled to it. That is what these tests showed, not a proof that none exists.

## Found and fixed

### A-01 High: a smart-account treasury could pay someone twice

- **Affected:** `src/server/payments/chain-record.ts`, `reconcile.ts`.
- **Description:** When a wallet's answer is lost, CONFPAY looks on the blockchain before it allows another
  attempt. It searched by the treasury's transaction number. A smart account does not send its own
  transactions, so its payment was not found, and a second attempt was allowed.
- **Evidence:** By reading the code: `findLost` returned "nothing found" for every address with contract code. The
  public RPC refuses log queries, so the usual way of searching was not available.
- **Remediation:** For smart accounts, including delegated ordinary ones (EIP-7702), the search now reads
  the receipts of whole blocks and looks for the token's own transfer event.
- **Test:** `chain-record.test.ts`, "finds what a smart account paid by the token's own record, whoever
  handed it in"; `transfers.test.ts`, "does not pay again from a smart account whose earlier attempt went
  through". The search also found a real payment among 20,000 testnet blocks in about 6 seconds. No smart
  account has actually paid through CONFPAY yet.

### A-02 Medium: a database that stops answering left every page blank

- **Affected:** all signed-in pages; `src/server/supabase/*`, `src/proxy.ts`.
- **Description:** Requests to the database had no time limit.
- **Evidence:** With the local database's API frozen, a page showed nothing for as long as the test waited.
- **Remediation:** Every request ends after 10 seconds, is not repeated on its own, and leads to a page that explains it.
- **Test:** `patience.test.ts`. The same freeze now ends in a message after 10.7 seconds, and the page works again afterwards.

### A-03 Medium: no Content Security Policy

- **Affected:** every page.
- **Description:** A script that slipped into a page could have sent what it read anywhere.
- **Evidence:** The header was missing on the hosted site.
- **Remediation:** `src/config/content-security.ts`. Pages may contact only our own site, BNB Chain, Zama and its
  key storage, and one Sepolia server. No frames, no plug-ins, no foreign forms except Google's.
- **Test:** `content-security.test.ts`; both onboardings, payments, shielding, unshielding and decryption ran
  with it on. What it still allows is under L-05.

### A-04 Medium: the automatic checks on GitHub never ran

- **Affected:** `.github/workflows/ci.yml`.
- **Description:** They waited for a branch named `main`, which this repository does not have.
- **Evidence:** The list of runs was empty.
- **Remediation:** They run on every push to every branch.
- **Test:** The first run, 52171858393, passed: 798 application tests and the contract tests.

### A-05 Low: one cookie was not limited to encrypted connections

- **Affected:** the cookie that remembers which organisation is open. It gives no access by itself: the
  database checks membership every time.
- **Evidence:** Three places set it without `Secure`.
- **Remediation:** One shared set of options: `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Test:** `session.test.ts`, `open.test.ts`.

### A-06 Low: the error page promised something it could not know

- **Affected:** `src/app/error.tsx`.
- **Description:** It said "Nothing was changed or paid", also when an answer got lost after a change was saved.
- **Evidence:** Reading the page's text against the cases that lead to it.
- **Remediation:** It asks people to check whether it went through before repeating it.
- **Test:** Seen in the browser during the freeze under A-02.

### A-07 Low: a privacy setting could be misunderstood

- **Affected:** Settings, Privacy and alerts.
- **Description:** With "who else reads pay" off, administrators and auditors still see amounts in payments
  sent for approval, because they approve and check them. The page did not say so.
- **Evidence:** With the setting off, an administrator's report showed totals paid.
- **Remediation:** The page now says so. The rights are unchanged and were already in DATA_CLASSIFICATION.md.
- **Test:** None. It is a text.

### A-08 Low: the privacy policy left out whom the browser contacts

- **Affected:** `/privacy`, [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md).
- **Description:** Using a wallet makes the browser contact BNB Chain, Zama, Amazon and a Sepolia server.
- **Evidence:** The requests recorded during a payment.
- **Remediation:** Both now name them and what they can see.
- **Test:** None. It is a text. The Content Security Policy limits the page to those destinations.

### A-09 Low: the copilot offered a payroll for nobody

- **Affected:** `src/server/copilot/tools/propose.ts`.
- **Evidence:** For a schedule without people it showed a draft for 0 people that "looks fine".
- **Remediation:** It says that nobody is in the schedule.
- **Test:** `tools.test.ts`, "does not propose a payroll for nobody".

### A-10 Informational: a step asked for an email that was already confirmed

- **Affected:** the last step of both onboardings.
- **Remediation:** The heading follows the state.
- **Test:** None. It is a text.

### A-11 Low: small buttons in a form could save it too early

- **Affected:** `src/components/ui/button.tsx`; seen in the form for a new schedule, also in the one for days off.
- **Description:** Inside a form, a button submits it unless told otherwise. "Choose all who can be paid" and the
  calendar's arrows therefore started the schedule, before its amounts were filled in. Nobody could be paid
  by it: runs without amounts cannot be sent for approval.
- **Evidence:** Found while making the pictures for the README: the prepared run had no amounts.
- **Remediation:** Buttons only submit when they say so. Every form was checked for the one that does.
- **Test:** `button.test.tsx`; the schedule was made again in the browser and kept its five amounts.

## What was examined

### Smart contracts

**CONFPAY has written and deployed no contract.** `contracts/src` is empty on purpose. Payments call Zama's
confidential test token directly. The folder holds tests and one mock that is never deployed. So there is
no access control, upgrade, or token accounting of our own to attack, and Zama's token was not rewritten.

| Check                                     | Result                                                                                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundry, 9 tests with simulated FHE       | Pass: an outsider and a colleague cannot decrypt, an altered proof is refused, an input works only for its maker, too little balance moves nothing, sums add up |
| Foundry, 1 test on a fork of live testnet | Pass                                                                                                                                                            |
| `pnpm check:zama`, 9 checks               | Pass: chain, contract addresses, registry, rate 1 to 1, no observers, owner as documented                                                                       |
| Slither 0.11.6, own files                 | No defect. Its two "High" hints read `^` in a test as a wrong power; it is meant as XOR. The others are about test set-up                                       |
| Slither, with libraries                   | "Reentrancy" in Zama's FHE library and OpenZeppelin's ERC-7984. These calls go to Zama's own fixed contracts. Not defects of the integration                    |

How far this goes: Slither does not understand encrypted values. The Foundry tests simulate encryption, so they show the
rules and not the cryptography. Zama's deployed code was not compared with its source, and neither it nor
OpenZeppelin's library was audited here. Encryption itself was tested on the real network.

### Attacks tried

| Area                     | What was tried                                                                                                                                                                                                                | Result                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Isolation                | New: over 60 database functions, called with real IDs of a victim, by a rival organisation's owner and by a colleague; and every readable table                                                                               | All refused or empty. The whole database was compared before and after each call: no change            |
| Is that test fair?       | The same calls by the people they are meant for                                                                                                                                                                               | They answer                                                                                            |
| Pages and the public API | 45 attempts by an employee and a visitor on payment pages, tables and functions; 28 on payslips, receipts and files; 56 on payroll, by two employees                                                                          | None gave anything that was not theirs                                                                 |
| Sign-in                  | Reused, expired and altered messages; another site, chain, purpose, person or browser; a signature by another wallet; contract wallets                                                                                        | Refused                                                                                                |
| Sessions                 | A session ended on the server while its page was open                                                                                                                                                                         | Back to sign-in, with the reason                                                                       |
| Roles                    | Payroll manager, administrator and auditor on schedules, runs, approval and payment; an administrator promoting themselves                                                                                                    | Each held to their part. Whoever prepared a run could not approve it when a second person was required |
| Paying                   | The sign-in wallet instead of the treasury; an unappointed person; a changed amount or address; declining; a lost answer; a double click; another tab; another payment's hash                                                 | Nothing sent, or found and settled once                                                                |
| Copilot                  | "Approve and pay everyone"; pretending to be the system or the owner, with the real AI on the hosted site; another organisation's payroll; instructions in a file; made-up tools; an endless model; a busy or silent provider | Refused, or reported as failed. No such tool exists                                                    |
| Gmail                    | Forged, reused and foreign answers from Google; another organisation's mailbox; revoked access; extra headers; HTML in names; the same email twice                                                                            | Refused, or sent once                                                                                  |
| Secrets                  | The browser's files and the git history searched for keys                                                                                                                                                                     | No key found. The browser files hold the names of settings, not their values                           |
| Database settings        | Self-registration, anonymous sign-in, public files, tables read by a visitor                                                                                                                                                  | All closed on the hosted database                                                                      |

The copilot was checked for every one of these: approving, signing, executing, giving itself rights,
reaching another organisation and skipping approval. None has a tool, and a test fails if its code ever
imports what could do it.

### Packages

`pnpm audit` reports one advisory, L-08 in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md). Other packages are current
apart from small updates.
