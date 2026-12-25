# Implementation status

Updated 25 December 2026, after Prompt 03 (authentication, onboarding, roles and two workspaces).

## Built

| Area                                                 | State                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------- |
| Design system, light and dark                        | Done. Tokens and rules are in ARCHITECTURE.md                             |
| Theme choice: light, dark or match device            | Done; remembered, no flash on load                                        |
| Logo switching                                       | Done, with the official black and white files                             |
| Home, product, how it works, security pages          | Done; previews use product components with sample data                    |
| Registration, email confirmation, sign-in, sign-out  | Done                                                                      |
| Password reset and change, sign out everywhere       | Done                                                                      |
| Google sign-in                                       | Built, never run: it needs a Google client. Hidden until Supabase has one |
| Employer onboarding, 7 steps, progress saved         | Done                                                                      |
| Employee onboarding by invitation                    | Done                                                                      |
| Six roles, several organisations per person          | Done; enforced in Postgres                                                |
| Team, workforce, organisation settings, activity log | Done                                                                      |
| Employer and employee workspaces                     | Done: separate layouts and routes under `/app`                            |
| Linking a wallet by signature                        | Done; run with a test wallet, not a real extension                        |
| Wallet network switch                                | Built; not run                                                            |
| Zama provider                                        | Mounted in the workspaces; no screen uses it yet                          |
| Contract toolchain                                   | Done; local and live-fork tests pass                                      |
| CI                                                   | Written; runs on GitHub                                                   |

### How it was checked

- `pnpm check` runs 97 tests. The database suite applies the real migrations to in-process Postgres and
  covers cross-organisation access, escalation, invitation reuse and expiry, and the last owner.
- A browser run of 54 checks went through both onboardings, every route restriction, replayed employer
  requests, password recovery and session expiry. It used Supabase's own Auth server (2.200.0) and
  PostgREST (16.8) on Postgres 16, but **not a hosted Supabase project**. The scripts are not in the
  repository.
- The new pages were checked at 320, 390 and 1280 pixels, the public pages up to 1920: no horizontal
  overflow, and axe-core found no WCAG 2.2 AA violations. Not checked: Safari, Firefox, physical devices
  and screen readers.

## Not built

- Payroll, schedules, copilot, payments, transactions, reports, payslips, receipts and notifications:
  each route is guarded and shows an honest empty state, without sample data.
- Emailing invitations. The inviter copies the link or opens it in their mail program.
- Changing an email address, deleting an account, two-factor sign-in, leaving an organisation.
- Contracts: `contracts/src` is empty. The token is Zama's; whether CONFPAY needs a payroll contract
  of its own, for batches and approvals, is a decision for the payments work.
- AI copilot provider. The copilot on the public pages is a scripted example, labelled as one.

## Blockers

| Blocker                                | Blocks                     | Who resolves it              |
| -------------------------------------- | -------------------------- | ---------------------------- |
| No Supabase project                    | Anyone signing in for real | Owner: create it, see README |
| No funded testnet wallet               | Deployment, live payments  | Owner: use a faucet          |
| Pay data storage (see ARCHITECTURE.md) | Payroll schema, copilot    | Owner, before payroll        |
| AI provider not chosen                 | Copilot                    | Owner, before copilot        |

## Known gaps

- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- A smart contract wallet cannot be linked.
- An access token stays valid until it expires (an hour by default) after a password change or "sign out
  everywhere". Roles
  are read on every request, so removing someone from an organisation is immediate.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
