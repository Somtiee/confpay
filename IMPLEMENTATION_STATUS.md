# Implementation status

Updated 25 December 2026, after Prompt 01 (foundation).

## Built

| Area                                             | State                                                           |
| ------------------------------------------------ | --------------------------------------------------------------- |
| Home, product, features, security pages          | Done, first version                                             |
| Sign-in, sign-out, session refresh, role routing | Done; exercised against a mock Supabase API, not a real project |
| Identity schema and row level security           | Done; tested on in-process Postgres                             |
| Employer and employee workspace shells           | Done, responsive, light and dark                                |
| Wallet connection and network switch             | Built; only the "no wallet" case has been run                   |
| Zama provider                                    | Mounted in the workspaces; no screen uses it yet                |
| Contract toolchain                               | Done; local and live-fork tests pass                            |
| CI                                               | Written; first run happens on GitHub                            |

## Not built

- Employer registration and invitation acceptance: the pages exist and say they are not open.
- All 9 employer modules, all 5 employee modules, notifications and account settings: each route is
  guarded and shows a placeholder without sample data.
- Contracts: `contracts/src` is empty. The token is Zama's; whether CONFPAY needs a payroll contract
  of its own, for batches and approvals, is a decision for the payments work.
- AI copilot provider.

## Blockers

| Blocker                                | Blocks                        | Who resolves it       |
| -------------------------------------- | ----------------------------- | --------------------- |
| No Supabase project                    | Real sign-in, all stored data | Owner: create it      |
| No funded testnet wallet               | Deployment, live payments     | Owner: use a faucet   |
| Pay data storage (see ARCHITECTURE.md) | Payroll schema, copilot       | Owner, before payroll |
| AI provider not chosen                 | Copilot                       | Owner, before copilot |

## Known gaps

- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
