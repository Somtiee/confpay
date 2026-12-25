# Architecture

## Overview

One Next.js application and one Foundry package, in a pnpm workspace.

```
Browser
  React UI ── server actions ──> Next.js server ──> Supabase (auth, Postgres with RLS)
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
  app/                 Routes only: (marketing), (auth), (app)/employer, /employee, /(shared)
  components/ui/       Primitives in shadcn/ui style. No product, server or blockchain imports
  components/          Shared product components, such as ConfidentialAmount and the workspace shell
  config/modules.ts    Registry of signed-in areas; sidebars, titles and features page read it
  features/<name>/     One folder per feature: schema, server actions, components, tests
  server/              Server-only code: auth, Supabase, AI. Imports "server-only"
  blockchain/          Network constants, wallet and Zama providers
  env/                 The only place that reads process.env
supabase/migrations/   Database schema and access rules
contracts/             Foundry package
tests/database/        Migrations and RLS policies run against in-process Postgres
```

ESLint enforces the `env` and `components/ui` rules. `server-only` breaks the build if server code is
imported into the browser bundle.

## Privacy model

| Information                           | Where it lives             | Who can read it                         |
| ------------------------------------- | -------------------------- | --------------------------------------- |
| Payment amounts and token balances    | Encrypted on-chain         | Holder; payer and recipient per payment |
| Addresses, timing and token           | Public on-chain            | Anyone                                  |
| Amounts shielded or unshielded        | Public on-chain            | Anyone                                  |
| Names, roles, organisation membership | Postgres, protected by RLS | The person, managers, operators         |

Two consequences for the payroll modules:

- **Funding can leak.** Shielding exactly one month's payroll publishes its total. The product should
  encourage round or early top-ups.
- **A successful transaction is not proof of payment.** ERC-7984 moves zero, without reverting, when
  the balance is too low. A pay run must decrypt and compare the transferred amount before it is
  marked paid. `contracts/test/ToolchainCompatibility.t.sol` demonstrates this.

**Open decision:** the employer needs salary figures off-chain to prepare a run and the copilot needs
them to draft one. Storing them in Postgres under RLS is simple but lets the operator read them;
encrypting them in the browser protects them but limits reports and the copilot. No table stores pay
data yet, so this can still go either way. It must be settled before the payroll schema.

## Access control

- `src/proxy.ts` only refreshes the session cookie. It is not a security boundary.
- Every protected page calls `requireWorkspace` or `requireAnyWorkspace`, as does its layout. A layout
  does not re-run on client navigation, so the call in the page is the one that counts.
- Postgres row level security applies underneath. The app connects as the signed-in user.
- Roles `owner`, `admin` and `finance` use the employer workspace; `employee` uses the portal. An
  employee cannot list colleagues.
- Memberships have no write grant. They change only through SQL functions that check the caller.

## AI Payout Copilot

`src/server/ai/payout-copilot.ts` fixes the contract before a provider is chosen. The model returns
worker IDs and whole base units. It cannot supply a wallet address, approve a run or sign. Its output
is parsed strictly, checked against policy and approved by a person.

## Errors

Server actions return `ActionResult` for expected failures, with a message that is safe to show.
Anything unexpected throws and reaches `src/app/error.tsx`, which shows a reference, not details.

## Decisions

| Decision                               | Reason                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| Foundry with `@fhevm/forge`            | Zama's current template; its chain table includes BNB testnet, so fork tests work        |
| `@fhevm/solidity` 0.14.9, not `latest` | npm `latest` (0.13.4) has no BNB configuration and reverts on chain 97                   |
| Zama's `cUSDCMock` as payroll token    | Official, anyone can mint its underlying, and we need no token of our own                |
| Direct relayer access, no proxy route  | The testnet relayer needs no key. Mainnet does, and would need a server-side proxy       |
| TypeScript 6.0 and ESLint 9            | `eslint-config-next` supports TypeScript below 6.1; its plugins do not declare ESLint 10 |
| `motion`                               | The current package name of Framer Motion                                                |
| PGlite for database tests              | Runs the real migrations and policies on Postgres without Docker                         |
| Fonts from npm, bundled                | No request to a font host at build or run time                                           |
