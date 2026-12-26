# Implementation status

Updated 25 December 2026, after Prompt 03A (wallet-first identity).

## Built

| Area                                                      | State                                                                |
| --------------------------------------------------------- | -------------------------------------------------------------------- |
| Design system, light and dark                             | Done. Tokens and rules are in ARCHITECTURE.md                        |
| Theme choice: light, dark or match device                 | Done; remembered, no flash on load                                   |
| Logo switching                                            | Done, with the official black and white files                        |
| Home, product, how it works, security pages               | Done; previews use product components with sample data               |
| Wallet sign-in, sign-out, sign out everywhere             | Done                                                                 |
| Several wallets per account, account switching            | Done                                                                 |
| Contract wallets (ERC-1271)                               | Done; run with a contract on a local chain                           |
| WalletConnect                                             | Built; hidden until a project ID is set, not run against the relay   |
| Employer onboarding, 7 steps, progress saved              | Done                                                                 |
| Employee onboarding by invitation                         | Done                                                                 |
| Six roles, several organisations per person               | Done; enforced in Postgres                                           |
| Team, workforce, organisation settings, activity log      | Done                                                                 |
| Employer and employee workspaces                          | Done: separate layouts and routes under `/app`                       |
| Treasury by signature, approval policy, appointed wallets | Done; payment requests have no screen yet                            |
| Payment authorisation (EIP-712)                           | Database and server code tested; nothing calls it yet                |
| Optional, confirmed email address                         | Done; needs an SMTP server to reach people outside the Supabase team |
| Zama provider                                             | Ready; no screen uses it yet                                         |
| Contract toolchain                                        | Done; local and live-fork tests pass                                 |
| CI                                                        | Written; runs on GitHub                                              |

### How it was checked

- `pnpm check` runs 149 tests. They cover wrong domain, chain, address, nonce and purpose, reused and
  expired requests, invalid signatures, and the wallet interface. The database suite applies the real
  migrations to in-process Postgres and covers cross-organisation access, escalation, invitations,
  payment approval, the upgrade from email accounts and its rollback.
- Browser runs of 87 checks went through both onboardings, every route restriction, replayed requests
  and signatures, several wallets, account switching, sessions ending and the optional email. They used
  Supabase's own Auth server (2.200.0) and PostgREST (16.8) on Postgres 16, and a simulated browser
  wallet. On the live
  site, the same simulated wallet signed in and out, held no role and was kept out of the employer
  pages; creating organisations and inviting were not tried there. **Not used: a real wallet extension
  or a phone.**
  The scripts are not in the repository.
- The new pages were checked at 320, 390 and 1280 pixels, the public pages up to 1920: no horizontal
  overflow, and axe-core found no WCAG 2.2 AA violations. Not checked: Safari, Firefox, physical devices
  and screen readers.

## Not built

- Payroll, schedules, copilot, payments, transactions, reports, payslips, receipts and notifications:
  each route is guarded and shows an honest empty state, without sample data.
- Emailing invitations, and any Gmail connection. The inviter copies the link.
- Deleting an account, leaving an organisation, recovering a lost only wallet.
- Contracts: `contracts/src` is empty. The token is Zama's; whether CONFPAY needs a payroll contract
  of its own, for batches and approvals, is a decision for the payments work.
- AI copilot provider. The copilot on the public pages is a scripted example, labelled as one.

## Blockers

| Blocker                  | Blocks                    | Who resolves it       |
| ------------------------ | ------------------------- | --------------------- |
| No funded testnet wallet | Deployment, live payments | Owner: use a faucet   |
| AI provider not chosen   | Copilot                   | Owner, before copilot |

## Known gaps

- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- `@reown/appkit`, inside WalletConnect, pins zod 3.22.4, which has a high-severity advisory
  (GHSA-mrhx-c7xc-m3w5): oversized input can exhaust memory. It runs only in the visitor's own browser,
  only with WalletConnect switched on, and has no compatible fix yet.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
