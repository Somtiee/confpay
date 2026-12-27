# Implementation status

Updated 27 December 2026, after Prompt 10 (email through Gmail).

## Built

| Area                                                          | State                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Design system, light and dark                                 | Redesigned in 03B. See docs/DESIGN.md                                                      |
| Theme choice: light, dark or match device                     | Done; remembered, no flash on load                                                         |
| Logo switching                                                | Done, with the official black and white files                                              |
| Home, product, how it works, security pages                   | Redesigned in 03B; demonstrations use the real components                                  |
| Wallet sign-in, sign-out, sign out everywhere                 | Done                                                                                       |
| Several wallets per account, account switching                | Done                                                                                       |
| Contract wallets (ERC-1271)                                   | Done; run with a contract on a local chain                                                 |
| WalletConnect                                                 | Built; hidden until a project ID is set, not run against the relay                         |
| Employer onboarding, 7 steps, progress saved                  | Done                                                                                       |
| Employee onboarding by invitation                             | Done                                                                                       |
| Six roles, several organisations per person                   | Done; enforced in Postgres                                                                 |
| One wallet: paid by several companies, running others         | Done; one menu to switch, join and create                                                  |
| Team, workforce, organisation settings, activity log          | Done                                                                                       |
| Employer and employee workspaces                              | Done: separate layouts and routes under `/app`                                             |
| Employment records, search, filters, sorting, paging          | Done; searched in the database                                                             |
| Pages in every list that can grow                             | Done; one control (`page-bar`, `paged-list`), read a page at a time where possible         |
| Inviting one person or a CSV file, preview and error file     | Done; bound to a wallet, everyone or no one, up to 500                                     |
| Invitations: waiting, expired, accepted, cancelled, again     | Done                                                                                       |
| Person page: edit, suspend, end, remove, history              | Done                                                                                       |
| Agreed pay                                                    | Done; encrypted by our server. Needs `DATA_ENCRYPTION_KEY`                                 |
| Documents with versions, both ways, payslips included         | Done; encrypted by our server. Needs `DATA_ENCRYPTION_KEY`                                 |
| Pay wallet history and optional approval                      | Done; payments and payroll follow it                                                       |
| Who else reads pay, alerts, session length, devices           | Done                                                                                       |
| Notifications                                                 | Done in the app, with read and unread and a choice of topics; by email as an extra         |
| Schedules: weekly, two-weekly, twice monthly, monthly, custom | Done; the database prepares due runs by itself, with nobody signed in                      |
| Pay calendar: time zone, working days, days off               | Done                                                                                       |
| Payroll Studio: people, amounts, bonuses, review              | Done; drafts are encrypted, saved, compared with last time                                 |
| Payroll CSV import                                            | Done; matched, checked and corrected before use, reference kept                            |
| Approval, signature and payment of a run                      | Done; run on the live testnet. One transaction per person                                  |
| Partly paid runs, holds, corrections, cancelling              | Done; nobody is paid twice                                                                 |
| Payroll reports, dashboards, employee paydays                 | Done; from real records only                                                               |
| Copilot: built-in checks and drafts, one click                | Done; from real records, no AI needed                                                      |
| Copilot: requests in plain words                              | Works on the hosted site with Groq (free). Claude (paid) is built, **not yet run**         |
| Copilot: limits, activity, retention                          | Done; in the database                                                                      |
| Treasury by signature, approval policy, appointed wallets     | Done                                                                                       |
| Confidential balance, shield, unshield, test money            | Done; run on the live testnet                                                              |
| Paying one person: prepare, approve, authorise, send          | Done; run on the live testnet, with recovery from a lost wallet reply                      |
| Payment Command Centre: checklist, fee, progress, receipts    | Done; run on the live testnet, for one person and for whole runs                           |
| Every attempt kept, with its history                          | Done; states guarded in the database                                                       |
| Finding lost payments with no browser open                    | Done; run on the hosted site, by its own scheduler                                         |
| Employee's payments and receipts, opened by their wallet      | Done; run on the live testnet                                                              |
| Employee portal: overview, balance, payments, paydays, wallet | Done; run on the live testnet. See EMPLOYEE_PORTAL.md                                      |
| Payslips made from checked payroll payments, with PDF         | Done; amounts encrypted by our server                                                      |
| Receipts as PDF, with and without the amount                  | Done                                                                                       |
| Announcements to everyone, employees or contractors           | Done; in the app, and by email if wanted                                                   |
| Gmail: connect, test, check, disconnect                       | Done against a stand-in for Google; **not yet run with a real account**                    |
| Emails: invitations, reminders, approvals, payments, payslips | Done; queue, retries, limits, log. No amounts, one recipient each                          |
| Email choices, for organisations and for each person          | Done                                                                                       |
| Copilot: drafts of announcements and invitation notes         | Done; a person reads and sends them                                                        |
| Privacy policy page                                           | Done; Google asks for one                                                                  |
| Transactions and payment status                               | Done; from records the server checked on chain                                             |
| Optional, confirmed email address                             | Done; with Google, or a code sent by the organisation's Gmail; offered in both onboardings |
| Cancelling a payment, also after it was authorised            | Done; refused once anything is being sent                                                  |
| Contract toolchain                                            | Done; local and live-fork tests pass                                                       |
| CI                                                            | Written; runs on GitHub                                                                    |

### How it was checked

- **Email** (Prompt 10): automated tests run the application's code, the real database rules and Google's own
  library against a local server that plays Google: connecting, forged and reused answers, a missing
  permission, revoked and expired keys, two organisations, retries, breaks, no answer, duplicates. In a browser
  on a local copy: connecting (also in the onboarding, and with the box for sending left empty), a test, invitations, an address confirmed by code and by Google, a reminder, announcements, a copilot
  draft posted by a person, lost access, reconnecting and disconnecting. The changed pages were checked with
  axe-core at 320, 390 and 1280 pixels, and before the database update as well. The emails were looked at in
  Chromium in both themes. **Not checked: a real Google account, and how Gmail, Outlook or Apple Mail show them.**

- **The employee portal** ran in a browser against a local copy of the stack and the real test network: a new
  person went from an invitation to their portal, changed their pay wallet and had it approved; another opened
  their balance and a payment. A colleague and a visitor were refused at every page, file and database
  function tried. Twelve pages at 320, 390, 820 and 1440 pixels, some in light and some in dark, had
  no accessibility findings (axe) and nothing wider than the screen. The site was also run on the database as it was before this update: employers
  keep working, employees get a notice.
- **Confidential payments** ran on BNB testnet with real encryption, by script and through the app's own
  screens: [docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md). The app ran on a local copy of the
  stack with a scripted wallet that signs and sends for real. A colleague and an auditor were added
  there: the colleague got nothing through pages or the database's API, the auditor could press nothing.
  The hosted site then made a payment too, with its own database.
- Contract tests: 9 on a local chain and 1 on a fork, **both with simulated encryption**.
- **Payroll** (Prompt 06): 45 database tests and 38 others cover every kind of schedule, month ends, leap
  years, time zones and clock changes, pauses, missed and concurrent runs, imports, approval, partly paid
  runs and isolation. In a browser on a local copy of the stack, the database prepared a run by itself; it was
  filled from a file with three bad rows of five, approved, signed and paid to three people on BNB testnet.
  A second run was stopped after one of two payments and finished later. Owner, payroll manager,
  administrator and auditor were each held to their part, and two employees got nothing of the runs
  through pages or the database's API. 16 pages were checked with axe-core at four sizes; an unnamed table
  column and 3 pixels of overflow at 320 were fixed.
- **The copilot** (Prompt 07): 157 tests, described in [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md#how-it-is-tested).
  In a browser on a local copy of the stack, without AI, all eight checks ran on real records. With a
  scripted stand-in for each provider's API: an owner turned AI on, a typed request became a proposal, nothing
  was saved before the click, and one draft after it. The requests that reached the stand-in were searched for
  the names, wallets, token and schedules of the organisation and had none. An administrator and an auditor
  saw no salaries and got no draft (they may see what was paid); an employee, an outsider, a visitor and another site were refused. Earlier
  runs for Prompts 01 to 06 passed again, and a pay run was approved by a second person, signed and paid to
  three people on BNB testnet. The page was checked with axe-core at four sizes in both themes; one list that
  the keyboard could not reach was fixed. With `openai/gpt-oss-120b` at Groq, on the hosted site, six typed requests in a test organisation were answered as meant: a question, two drafts, a summary, a request to approve and pay, which it refused, and one without an amount, where it asked. That is a first look, not a measurement.
- **Payment execution** (Prompt 08): 83 new tests, 19 of them with a simulated wallet clicking through the
  Command Centre. On a local copy of the stack with real encryption, nine
  payments, in three runs and one on its own, were declined, interrupted, given up, confirmed late, stopped and resumed on BNB testnet. On the hosted site one more was declined, cut off, given up, sent with the answer lost, and found by the scheduler with no page open;
  nobody was paid twice. Details and hashes: [TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md#the-payment-command-centre).
  The browser runs for sign-in, onboarding, roles, the workforce, payroll and the copilot passed again. The new
  pages, dialogs and details were checked with axe-core from 320 to 1280 pixels in both themes; one page
  that was too wide at 320 was fixed.
- `pnpm check` runs 599 tests. They cover wrong domain, chain, address, nonce and purpose, reused and
  expired requests, invalid signatures, and the wallet interface. The database suite applies the real
  migrations to in-process Postgres and covers cross-organisation access, escalation, invitations,
  payment approval, the workforce, agreed pay, documents, settings, every upgrade and its rollback.
- **The workforce** (Prompt 05) ran in a browser on a local copy of the stack, Supabase Storage included: a
  person invited with pay, a CSV file with four bad rows of six, a wrong wallet refused, joining, pay
  opened and changed, documents both ways, approval of a pay wallet, suspension and deletion. An employee's
  own session was then turned on the database's API in 26 ways and got nothing that was not theirs. A
  payroll manager, administrator, auditor and stranger were each held to their role. A payment on BNB
  testnet and its decryption passed again afterwards. 21 pages fit at 360, 768, 1024 and 1280 pixels, and
  15 were checked with axe-core; one finding, fixed. On the hosted site, with its own database and key, a test company
  then recorded and opened agreed pay and shared a payslip; the employee opened it and a colleague was
  refused. Importing, approving wallets and suspending were not repeated there.
- Browser runs of 87 checks went through both onboardings, every route restriction, replayed requests
  and signatures, several wallets, account switching, sessions ending and the optional email. They used
  Supabase's own Auth server (2.200.0) and PostgREST (16.8) on Postgres 16, and a simulated browser
  wallet. On the live
  site, the same simulated wallet signed in and out, held no role and was kept out of the employer
  pages; creating organisations and inviting were not tried there. **Not used: a real wallet extension
  or a phone.**
  The scripts are not in the repository.
- After the redesign, the same sign-in, onboarding, role and invitation runs passed again on a local copy
  of the stack. A further run covered workspace navigation, the directory, the payroll draft, the
  employee tabs, the theme and keyboard use.
- 28 pages were checked with axe-core at 320, 390, 768 and 1280 pixels in both themes, with reduced
  motion on. No horizontal overflow. The only WCAG 2.2 AA findings were low contrast in the home page's
  opening animation, fixed and checked again at 1280 pixels. Text part-way through a fade can still
  measure low. Not checked: Safari, Firefox, physical devices and screen readers.

## Not built

- Payment without a person. Schedules prepare; people approve and sign ([docs/PAYROLL.md](./docs/PAYROLL.md)).
- Taxes, hours and holiday calendars of countries.
- Reading mail, attachments, and providers other than Gmail. All on purpose or for later.
- Changing the encryption key, and automatic retention limits.
- Deleting an account, leaving an organisation, recovering a lost only wallet.
- Contracts: `contracts/src` is empty on purpose. The treasury uses Zama's token directly.
- Scanned documents and spreadsheets other than CSV in the copilot.

## Blockers

- **Email on the hosted site** needs three things only the project owner can do: run
  `20270104000000_mail.sql`, make a Google client, and put its two values into Vercel. Until then the site
  works as before.
- **Google's verification is not done.** Before it, only accounts listed as test users can connect, for 7 days
  at a time. What Google wants is in [docs/GMAIL.md](./docs/GMAIL.md#what-google-still-has-to-approve).

## Known gaps

- On the hosted site one scheduled run for one person has been prepared and paid. Imports, partly paid runs
  and corrections were tried on a local copy only.
- A free Supabase project pauses after a week without use, and the scheduler with it. Missed runs are
  prepared once it is back.
- One wallet confirmation and 20 to 30 seconds per person.
- `payment_items` holds what each person is paid in plain text once a run is sent for approval, readable by
  the employer side and whoever operates the database.
- What confidentiality does not cover is in [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md#8-what-remains).
- No payment has been made on a phone or from a smart-contract treasury. The project owner has made one on
  the hosted site with a real browser wallet.
- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- `@reown/appkit`, inside WalletConnect, pins zod 3.22.4, which has a high-severity advisory
  (GHSA-mrhx-c7xc-m3w5): oversized input can exhaust memory. It runs only in the visitor's own browser,
  only with WalletConnect switched on, and has no compatible fix yet.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
