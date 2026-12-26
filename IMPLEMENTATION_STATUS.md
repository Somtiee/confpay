# Implementation status

Updated 26 December 2026, after Prompt 04 (confidential payments).

## Built

| Area                                                      | State                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------------------- |
| Design system, light and dark                             | Redesigned in 03B. See docs/DESIGN.md                                 |
| Theme choice: light, dark or match device                 | Done; remembered, no flash on load                                    |
| Logo switching                                            | Done, with the official black and white files                         |
| Home, product, how it works, security pages               | Redesigned in 03B; demonstrations use the real components             |
| Wallet sign-in, sign-out, sign out everywhere             | Done                                                                  |
| Several wallets per account, account switching            | Done                                                                  |
| Contract wallets (ERC-1271)                               | Done; run with a contract on a local chain                            |
| WalletConnect                                             | Built; hidden until a project ID is set, not run against the relay    |
| Employer onboarding, 7 steps, progress saved              | Done                                                                  |
| Employee onboarding by invitation                         | Done                                                                  |
| Six roles, several organisations per person               | Done; enforced in Postgres                                            |
| Team, workforce, organisation settings, activity log      | Done                                                                  |
| Employer and employee workspaces                          | Done: separate layouts and routes under `/app`                        |
| Workforce directory, person pages, bulk copy and export   | Done; exports stay on the device                                      |
| Notifications                                             | Done; worked out from current records, with no read or unread state   |
| Payroll Studio                                            | Drafts and checks a run with real people; cannot save or send         |
| Recurring schedule planner                                | Works out dates; cannot save                                          |
| Copilot workspace                                         | Interface done; three scripted examples, no AI model                  |
| Treasury by signature, approval policy, appointed wallets | Done                                                                  |
| Confidential balance, shield, unshield, test money        | Done; run on the live testnet                                         |
| Paying one person: prepare, approve, authorise, send      | Done; run on the live testnet, with recovery from a lost wallet reply |
| Employee's payments and receipts, opened by their wallet  | Done; run on the live testnet                                         |
| Transactions and payment status                           | Done; from records the server checked on chain                        |
| Optional, confirmed email address                         | Done; needs an SMTP server to reach people outside the Supabase team  |
| Contract toolchain                                        | Done; local and live-fork tests pass                                  |
| CI                                                        | Written; runs on GitHub                                               |

### How it was checked

- **Confidential payments** ran on BNB testnet with real encryption, by script and through the app's own
  screens: [docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md). The app ran on a local copy of the
  stack with a scripted wallet that signs and sends for real. A colleague and an auditor were added
  there: the colleague got nothing through pages or the database's API, the auditor could press nothing.
- Contract tests: 9 on a local chain and 1 on a fork, **both with simulated encryption**.
- `pnpm check` runs 223 tests. They cover wrong domain, chain, address, nonce and purpose, reused and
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
- After the redesign, the same sign-in, onboarding, role and invitation runs passed again on a local copy
  of the stack. A further run covered workspace navigation, the directory, the payroll draft, the
  employee tabs, the theme and keyboard use.
- 28 pages were checked with axe-core at 320, 390, 768 and 1280 pixels in both themes, with reduced
  motion on. No horizontal overflow. The only WCAG 2.2 AA findings were low contrast in the home page's
  opening animation, fixed and checked again at 1280 pixels. Text part-way through a fade can still
  measure low. Not checked: Safari, Firefox, physical devices and screen readers.

## Not built

- Whole pay runs: saving a draft or sending it, saved schedules, reports and payslips. The service
  underneath takes a list of people already ([docs/PAYMENTS.md](./docs/PAYMENTS.md)). Each page is guarded, shows its real, empty state first, and then a labelled example.
- Emailing invitations, and any Gmail connection. The inviter copies the link.
- Deleting an account, leaving an organisation, recovering a lost only wallet.
- Contracts: `contracts/src` is empty on purpose. The treasury uses Zama's token directly.
- Paying without someone at the treasury wallet. It would need a limited delegation the organisation
  signs for.
- AI copilot provider. The copilot answers three scripted examples with invented people, labelled as such.
  Anything else gets a reply from the application saying that no model is connected.

## Blockers

| Blocker                                                | Blocks                      | Who resolves it            |
| ------------------------------------------------------ | --------------------------- | -------------------------- |
| `20261228000000_confidential_payments.sql` not yet run | Payments on the hosted site | Owner: Supabase SQL editor |
| No test BNB in the treasury wallet                     | Shielding and paying        | Owner: use a faucet        |
| AI provider not chosen                                 | Copilot                     | Owner, before copilot      |

## Known gaps

- What confidentiality does not cover is in [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md#8-what-remains).
- No payment has been made with a real wallet extension, on a phone, from a smart-contract treasury or
  on the hosted site.
- No Content Security Policy yet. INTEGRATIONS.md lists what it must allow.
- No browser end-to-end tests in the repository.
- `@reown/appkit`, inside WalletConnect, pins zod 3.22.4, which has a high-severity advisory
  (GHSA-mrhx-c7xc-m3w5): oversized input can exhaust memory. It runs only in the visitor's own browser,
  only with WalletConnect switched on, and has no compatible fix yet.
- `database.types.ts` is written by hand until a Supabase project exists to generate it from.
- ESLint 9 is no longer maintained; move to 10 when `eslint-config-next`'s plugins support it.
