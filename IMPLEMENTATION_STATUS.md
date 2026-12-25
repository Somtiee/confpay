# Implementation status

Updated 25 December 2026, after Prompt 02 (brand, design system and product experience).

## Built

| Area                                             | State                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------- |
| Design system, light and dark                    | Done. Tokens and rules are in ARCHITECTURE.md                         |
| Theme choice: light, dark or match device        | Done; remembered, no flash on load                                    |
| Logo switching                                   | Done; checked with stand-in files, **the official files are missing** |
| Home, product, how it works, security pages      | Done; previews use product components with sample data                |
| Employer registration, organisation creation     | Done; exercised against a mock Supabase API, not a real project       |
| Sign-in, sign-out, session refresh, role routing | Done; same                                                            |
| Identity schema and row level security           | Done; tested on in-process Postgres                                   |
| Employer and employee workspace shells           | Done: collapsible sidebar, phone bottom bar and drawer                |
| Wallet connection and network switch             | Built; only the "no wallet" case has been run                         |
| Zama provider                                    | Mounted in the workspaces; no screen uses it yet                      |
| Contract toolchain                               | Done; local and live-fork tests pass                                  |
| CI                                               | Written; runs on GitHub                                               |

Checked in Chromium at 320, 390, 820, 1100, 1440 and 1920 pixels: no horizontal overflow. axe-core
found no WCAG 2.2 AA violations on the public, account and workspace pages it was run on. Not checked:
Safari, Firefox, physical devices and screen readers.

## Not built

- Invitation acceptance: the page explains the steps and says it is not open. It needs an invitations
  table, which belongs to the workforce module.
- Password reset.
- All 9 employer modules, all 5 employee modules, notifications and account settings: each route is
  guarded and shows a placeholder without sample data.
- Contracts: `contracts/src` is empty. The token is Zama's; whether CONFPAY needs a payroll contract
  of its own, for batches and approvals, is a decision for the payments work.
- AI copilot provider. The copilot on the public pages is a scripted example, labelled as one.
- `Select` is ready for the modules but no screen uses it yet.

## Blockers

| Blocker                                | Blocks                        | Who resolves it       |
| -------------------------------------- | ----------------------------- | --------------------- |
| Official logo files (`public/brand`)   | Logo and browser tab icon     | Owner: add both files |
| No Supabase project                    | Real sign-in, all stored data | Owner: create it      |
| No funded testnet wallet               | Deployment, live payments     | Owner: use a faucet   |
| Pay data storage (see ARCHITECTURE.md) | Payroll schema, copilot       | Owner, before payroll |
| AI provider not chosen                 | Copilot                       | Owner, before copilot |

## Known gaps

- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
