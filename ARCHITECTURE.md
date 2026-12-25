# Architecture

## Overview

One Next.js application and one Foundry package, in a pnpm workspace.

```
Browser
  React UI ── server actions ──> Next.js server ──> Supabase (sessions, Postgres with RLS)
     │                                │
     │                                └──> AI model (planned): returns a draft, nothing else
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

ESLint enforces the `env` and `components/ui` rules. `server-only` breaks the build if server code is
imported into the browser bundle.

## Design system

Tokens live in `src/app/globals.css`; components never use raw colours or fonts.

- **Themes.** Each token has a light and a dark value, chosen separately. The device decides until
  someone picks a theme, which sets `data-theme` on `<html>` before first paint. The same attribute
  on any element gives that part of the page a theme of its own.
- **Logo.** `Logo` shows the black or white file from `public/brand` to suit the theme around it. The
  files are supplied, never redrawn.
- **Colour.** Charcoal on warm white, white on obsidian, one blue. Blue marks the main action, the
  current place and progress. Green, amber and red mean paid, needs attention and failed, always with
  an icon and a word. Chart colours were checked for colour-blind separation on both surfaces.
- **Sealed amounts.** `ConfidentialAmount` covers an encrypted value with a bar of fixed width, so the
  bar does not hint at the size of the number. Every on-chain amount is shown with it.
- **Motion.** CSS for anything on the first screen, Motion for shared indicators, scroll entrances and
  toasts. Both respect the reduced motion setting.
- **Small screens.** `DataTable` becomes a list when its container is narrow. Workspaces have a bottom
  bar and a drawer in place of the sidebar. Dialogs rise from the bottom edge.
- **Previews.** Public pages use the real product components with invented data, and say so.

## Privacy model

| Information                                    | Where it lives             | Who can read it                          |
| ---------------------------------------------- | -------------------------- | ---------------------------------------- |
| Payment amounts and token balances             | Encrypted on-chain         | Holder; payer and recipient per payment  |
| Addresses, timing and token                    | Public on-chain            | Anyone                                   |
| Amounts shielded or unshielded                 | Public on-chain            | Anyone                                   |
| Names, emails, countries, roles                | Postgres, protected by RLS | The person, the employer side, operators |
| Pay wallet, and the wallet someone joined with | Postgres, protected by RLS | The person, the employer side, operators |
| Other sign-in wallets                          | Postgres, protected by RLS | The person, operators                    |
| Salary figures entered for payroll (planned)   | Postgres, protected by RLS | The person, the employer side, operators |

Two consequences for the payroll modules:

- **Funding can leak.** Shielding exactly one month's payroll publishes its total. The product should
  encourage round or early top-ups.
- **A successful transaction is not proof of payment.** ERC-7984 moves zero, without reverting, when
  the balance is too low. A pay run must decrypt and compare the transferred amount before it is
  marked paid. `contracts/test/ToolchainCompatibility.t.sol` demonstrates this.

**Decision: salary figures live in Postgres.** The employer needs them off-chain to prepare a run,
reports and the copilot. The owner chose Postgres over encrypting them in the browser, knowing that
whoever operates the database can read them. What follows for the payroll schema:

- Row level security as for everything else: the employer side reads its own organisation's figures,
  people read their own, colleagues and other organisations read nothing.
- Amounts decrypted from the chain are still never sent to the server.
- Public pages must not claim that only the payer and recipient can read a salary. That is true of the
  on-chain amount alone, and the security page says so.

## Access control

Signing in creates a person and nothing else. Access comes only from rows in `member_roles`.

| Role            | Workspace | May grant                                      | Also                                   |
| --------------- | --------- | ---------------------------------------------- | -------------------------------------- |
| Owner           | Employer  | Every role                                     | Payment policy, treasury, activity log |
| Administrator   | Employer  | Payroll manager, auditor, employee, contractor | Treasury, approvals, activity log      |
| Payroll manager | Employer  | Employee, contractor                           | Prepares payments, reads settings      |
| Auditor         | Employer  | Nothing                                        | Reads settings and the activity log    |
| Employee        | Employee  | Nothing                                        | Reads only their own data              |
| Contractor      | Employee  | Nothing                                        | Reads only their own data              |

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

## AI Payout Copilot

`src/server/ai/payout-copilot.ts` fixes the contract before a provider is chosen. The model returns
worker IDs and whole base units. It cannot supply a wallet address, approve a run or sign. Its output
is parsed strictly, checked against policy and approved by a person.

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
| No wallet kit                           | wagmi finds installed wallets by itself; the list and its states are ours to design          |
| `es-toolkit`, `semver` overridden       | WalletConnect pins versions with known advisories                                            |
| Fonts from npm, bundled                 | No request to a font host at build or run time                                               |
