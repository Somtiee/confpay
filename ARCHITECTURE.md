# Architecture

## Overview

One Next.js application and one Foundry package, in a pnpm workspace.

```
Browser
  React UI ── server actions ──> Next.js server ──> Supabase (sessions, Postgres with RLS)
     │                                │
     │                                └──> AI model (optional): asks for tools, gets counts and codes
     │
     ├── wallet (signs) ──> BNB Smart Chain testnet: ERC-7984 confidential token
     └── Zama SDK (encrypts, decrypts) ──> Zama relayer
```

The server never holds a wallet key and never sees a value the browser decrypts from the chain.

## Layout

```
src/
  app/                 Routes only: (marketing), (auth), onboarding, welcome, app/employer, app/employee
  components/ui/       Primitives in shadcn/ui style. No product, server or blockchain imports
  components/product/  What a payment looks like: amounts, statuses, tables, payslips
  components/marketing/ Public pages. Their previews are built from components/product
  components/          Also brand (logo), theme, motion and the workspace shell
  config/modules.ts    Registry of signed-in areas; navigation, titles and product page read it
  features/<name>/     One folder per feature: schema, server actions, components, tests
  server/              Server-only code: auth, Supabase, AI. Imports "server-only"
  blockchain/          Network constants, connecting and signing, Zama provider
  env/                 The only place that reads process.env
supabase/migrations/   Database schema and access rules
supabase/rollback/     How to undo a migration that needs more than a restore
supabase/templates/    Email to paste into the Supabase dashboard
contracts/             Foundry package
tests/database/        Migrations and RLS policies run against in-process Postgres
```

Lists come in pages. `lib/pages.ts` asks the database for one page and its count, and `PageLinks` gives each
page an address. Lists that are needed whole, such as the people in a pay run, are paged on screen with
`usePages`. Only lists of what is signed for in one go are shown in full.

ESLint enforces the `env` and `components/ui` rules. `server-only` breaks the build if server code is
imported into the browser bundle.

## Design system

Tokens live in `src/app/globals.css`; components never use raw colours or fonts. The full guide is in
[docs/DESIGN.md](./docs/DESIGN.md): the idea behind it, themes, motion, the component map and the rules
for sample data.

## Privacy model

In full, with the threat model and who can decrypt what: [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md).
Every kind of data, how it is protected and which role reads it:
[docs/DATA_CLASSIFICATION.md](./docs/DATA_CLASSIFICATION.md).

| Information                                    | Where it lives             | Who can read it                                |
| ---------------------------------------------- | -------------------------- | ---------------------------------------------- |
| Payment amounts and token balances             | Encrypted on-chain         | Holder; payer and recipient per payment        |
| Addresses, timing and token                    | Public on-chain            | Anyone                                         |
| Amounts shielded or unshielded                 | Public on-chain            | Anyone                                         |
| Names, emails, countries, roles                | Postgres, protected by RLS | The person, the employer side, operators       |
| Pay wallet, and the wallet someone joined with | Postgres, protected by RLS | The person, the employer side, operators       |
| Other sign-in wallets                          | Postgres, protected by RLS | The person, operators                          |
| Amounts entered for payments                   | Postgres, protected by RLS | The employer side, operators                   |
| Employment records                             | Postgres, protected by RLS | The person, the employer side, operators       |
| Agreed pay, unsent pay runs, payslips          | Encrypted by our server    | Owner, payroll manager, server operator        |
| Other documents                                | Encrypted by our server    | The person, the employer side, server operator |

Two consequences for anything that pays:

- **Funding can leak.** Shielding exactly one month's payroll publishes its total. The product should
  encourage round or early top-ups.
- **A successful transaction is not proof of payment.** ERC-7984 moves zero, without reverting, when
  the balance is too low. A payment is marked paid only after the payer has decrypted and compared the
  transferred amount. `contracts/test/ToolchainCompatibility.t.sol` demonstrates this.

**Decision: salary figures live in Postgres.** The employer needs them off-chain to prepare a run,
reports and the copilot. The owner chose Postgres over encrypting them in the browser, knowing that
whoever operates the database can read them. What follows:

- Row level security as for everything else: the employer side reads its own organisation's figures,
  colleagues and other organisations read nothing. The person paid is not sent the figure either; they
  decrypt what arrived.
- Amounts decrypted from the chain are still never sent to the server.
- Public pages must not claim that only the payer and recipient can read a salary. That is true of the
  on-chain amount alone, and the security page says so.

## Access control

Signing in creates a person and nothing else. Access comes only from rows in `member_roles`.

| Role            | Workspace | May grant                                      | Also                                    |
| --------------- | --------- | ---------------------------------------------- | --------------------------------------- |
| Owner           | Employer  | Every role                                     | Payment policy, treasury, who reads pay |
| Administrator   | Employer  | Payroll manager, auditor, employee, contractor | Treasury, approvals, activity log       |
| Payroll manager | Employer  | Employee, contractor                           | Runs the workforce, prepares payroll    |
| Auditor         | Employer  | Nothing                                        | Reads settings and the activity log     |
| Employee        | Employee  | Nothing                                        | Reads only their own data               |
| Contractor      | Employee  | Nothing                                        | Reads only their own data               |

Someone can belong to any number of organisations, and hold one employer role and one employee role in
each: a finance lead is paid too.

There are three layers, and each one assumes that the layer above it can be bypassed.

1. **`src/proxy.ts`** refreshes the session and sends signed-out visitors to sign in. A courtesy.
2. **Pages and server actions** call `requireWorkspace` or `authoriseEmployer`. They read roles from
   the database on every request, so removing someone takes effect on their next click. A layout does
   not re-run on client navigation, so the call in the page is the one that counts.
3. **Postgres** decides. The app connects as the signed-in user, under row level security. Roles,
   memberships and invitations have no write grant; they change only through functions that check the
   caller with `private.may_grant`. `assignableRoles` mirrors that rule for the interface, and a test
   compares the two for every pair of roles.

The browser never states a role. It can name an organisation, which is looked up among the caller's own
memberships; the cookie that remembers the last one used is a preference and nothing more.

**Identity.** People sign in with a wallet. Postgres honours a session only while a live wallet signature
stands behind it. Sign-in, sessions, invitations, wallets, payment authorisation and the migration are in
[docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md).

**Activity log.** Triggers record changes to roles, invitations, wallets and payment control, however they were made. No
one can write, edit or delete entries through the app or the API. Whoever holds the database password
can.

**What the server vouches for.** Postgres cannot check a signature. The functions that record one, for a
wallet, a session, a treasury or a payment, are open to the secret key alone, which only
`src/server/supabase/admin.ts` uses. They repeat every other check, such as the caller's role.

One wallet is one person, who can be paid by several organisations and run others. The menu with the
organisation's name moves between them and creates new ones; invitations from others wait there, on the
overview and in the notifications. No organisation is told about someone's other ones.

## Workforce

`member_roles` says who may do something. `workers` says who is employed. They are separate because an
employment record starts before its person has an account and outlives their access.

| Table                            | Holds                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `workers`                        | One employment: details, status, the wallet invited, the approved pay wallet          |
| `compensation`                   | Agreed pay as ciphertext. Each change is a new row                                    |
| `payment_destination_history`    | Every pay wallet and treasury there has been, written by triggers                     |
| `documents`, `document_versions` | What a file is and who may open it. The files are in Storage, encrypted               |
| `notifications`                  | What each person was told, without amounts                                            |
| `user_settings`                  | Theme, session length, which notifications                                            |
| `organisation_settings`          | Who else reads pay, pay wallet approval, alerts                                       |
| `payslips`                       | A final snapshot per checked payroll payment, amounts as ciphertext                   |
| `announcements`                  | What an organisation told everyone in it                                              |
| `mail_messages`                  | Each email, to whom, and how it went. Not its text ([docs/GMAIL.md](./docs/GMAIL.md)) |

- **Joining.** Adding someone creates the record and an invitation bound to their wallet, in one
  transaction. Accepting it with that wallet puts the account behind the record and makes it active.
  An import adds everyone or no one.
- **Leaving.** Suspending or ending stops pay and keeps access to one's own records. Removing access
  also ends the employment. Only a record nobody ever joined can be deleted.
- **Who can be paid** is one computed column, `pay_state`. The directory, payroll, new payments and the
  database function that creates a payment request all follow it.
- **Pay wallets** are chosen by the person alone. An owner can require that a new one is approved first,
  which stops someone who took over an account from redirecting pay unnoticed.
- **Searching** happens in the database: `src/features/workforce/queries.ts` turns the address of the page
  into one query, under the reader's own access rules.
- **Updating.** The site and the database are updated separately. Until the newest
  migration has run, `databaseIsCurrent` shows a notice instead of failing pages.

## Payments

The treasury wallet pays each person directly through Zama's ERC-7984 token. The server decides whether
a payment may start, holds no key, and believes a transaction only after reading it on chain. The steps,
states, files and the interface for payroll are in [PAYMENT_ARCHITECTURE.md](./PAYMENT_ARCHITECTURE.md).

`payment_requests` hold what was approved, `payment_items` who gets what, and `payment_transfers` each
attempt to send it. A request's hash covers its items, and is checked again before anyone signs.

## Payroll

`payroll_plans` say who is paid, how much and when. `pg_cron` inside the database turns each due cycle into
a `payroll_runs` row for people to review, whether or not anyone has the site open. Submitting a run makes
one payment request, linked through `payroll_batches`, and everything after that is the payment service
above. Preparing, approving, authorising and holding the treasury wallet are four separate rights. States,
rules and the interface for the execution service are in [docs/PAYROLL.md](./docs/PAYROLL.md).

## Employee portal

Pages for the person who is paid, over the same payments and payroll. Database functions named `my_…` give out
the caller's own records and nothing else. PDFs are made per request in `src/server/pdf`. In full:
[EMPLOYEE_PORTAL.md](./EMPLOYEE_PORTAL.md).

## AI Payout Copilot

The copilot answers from an organisation's own records through fixed tools, which run the pages' own code as
the person who asked. A model, when there is one, chooses among them and never gets names, addresses or
amounts. All it can make is a proposal; a person confirms it and the payroll service saves the draft. The
model provider sits behind `src/server/ai/provider.ts`. In full: [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md).

## Errors

Server actions return `ActionResult` for expected failures, with a message that is safe to show.
Anything unexpected throws and reaches `src/app/error.tsx`, which shows a reference, not details.

## Decisions

| Decision                                | Reason                                                                                       |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| Foundry with `@fhevm/forge`             | Zama's current template; its chain table includes BNB testnet, so fork tests work            |
| `@fhevm/solidity` 0.14.9, not `latest`  | npm `latest` (0.13.4) has no BNB configuration and reverts on chain 97                       |
| Zama's `cUSDCMock` as payroll token     | Official, anyone can mint its underlying, and we need no token of our own                    |
| Direct relayer access, no proxy route   | The testnet relayer needs no key. Mainnet does, and would need a server-side proxy           |
| TypeScript 6.0 and ESLint 9             | `eslint-config-next` supports TypeScript below 6.1; its plugins do not declare ESLint 10     |
| `motion`                                | The current package name of Framer Motion                                                    |
| PGlite for database tests               | Runs the real migrations and policies on Postgres without Docker                             |
| Invitation links are copied, not sent   | Sending needs a mail service and its secret; the link works with any channel                 |
| Supabase sessions behind wallet sign-in | Keeps row level security and refresh working as before; no session code of our own to secure |
| The copilot's checks need no AI         | They work for organisations that want none, and cannot be wrong about what a model meant     |
| Copilot endpoint is a route             | A server action cannot stream an answer. It checks origin, session and membership itself     |
| No contract of our own                  | Zama's token already does confidential transfers; a vault would hold funds and add risk      |
| Decryption keys in memory only          | The SDK's default keeps them, and opened amounts, unencrypted in the browser for a month     |
| One transfer per person                 | The token has no batch transfer                                                              |
| No wallet kit                           | wagmi finds installed wallets by itself; the list and its states are ours to design          |
| `es-toolkit`, `semver` overridden       | WalletConnect pins versions with known advisories                                            |
| Server-side encryption for agreed pay   | The payroll team needs it without a wallet; a database leak must not reveal it               |
| `pg_cron` for schedules                 | Included in Supabase; needs no browser, web server or paid job service                       |
| Documents pass through our server       | The host limits a request to about 4.5 MB, hence 4 MB a file; no storage link can leak       |
| Fonts from npm, bundled                 | No request to a font host at build or run time                                               |
