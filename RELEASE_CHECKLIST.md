# Release checklist

28 December 2026, for https://confpay.vercel.app. Each line has one of these states:

- **Working**: seen working on the live site, by us, with test people and test money.
- **Partly**: works, with a limit that is named.
- **Not run**: built, but never tried against the real service.
- **Not built**: does not exist, and the app does not claim it.

Nothing in the workspaces is simulated. The only invented figures are on the public pages, and those say "Sample data".

"Tutorial n" is the chapter of the [tutorial video](./video-production/02-product-tutorial) that shows it. The
[feature verification matrix](./video-production/02-product-tutorial/feature-verification-matrix.xlsx) has the exact steps and results.

## Brand and public website

| Item                                       | State   | Note                                                                                 |
| ------------------------------------------ | ------- | ------------------------------------------------------------------------------------ |
| Logo in black and white versions           | Working | The official files, unchanged                                                        |
| Light, dark or the device's choice         | Working | Tutorial 14                                                                          |
| Home, product, how it works, security      | Working |                                                                                      |
| Explanation of Zama and of what is public  | Working | Tutorial 1                                                                           |
| Every screen size                          | Partly  | 320 to 1440 pixels in Chromium. Not on real phones, Safari or Firefox                |
| Wallet connection                          | Partly  | MetaMask on a computer. Other browser wallets untried; WalletConnect is switched off |
| Sign-in by signature, no password or email | Working | Tutorial 2                                                                           |

## Employer

| Item                                          | State   | Note                                                                                             |
| --------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------ |
| Creating an organisation                      | Working | Tutorial 3                                                                                       |
| Roles and separation of duties                | Working | Tutorial 3, 9, 14. Owner and payroll manager on the live site; administrator and auditor locally |
| Workforce, invitations bound to a wallet      | Working | Tutorial 4                                                                                       |
| Importing people from CSV                     | Working | Tutorial 4, with two bad rows found                                                              |
| Recurring schedules                           | Working | Tutorial 6. The hosted scheduler prepared a run by itself                                        |
| Payroll Studio, amounts from CSV              | Working | Tutorial 7, with three bad rows found                                                            |
| Approval, rejection, authorisation            | Working | Tutorial 9                                                                                       |
| Treasury, shielding                           | Working | Tutorial 5. Unshielding was run on the testnet, not filmed                                       |
| AI copilot                                    | Partly  | Tutorial 8. Works; the free AI allows few questions a minute and can word things wrongly         |
| Transactions, reports, activity log, settings | Working | Tutorial 14                                                                                      |

## Employee

| Item                                                  | State   | Note                                           |
| ----------------------------------------------------- | ------- | ---------------------------------------------- |
| Accepting an invitation, only with the invited wallet | Working | Tutorial 4                                     |
| Overview, paydays, history                            | Working | Tutorial 12                                    |
| Opening the own confidential balance and payments     | Working | Tutorial 12. Decrypted by Zama for that wallet |
| Payslips and receipts as PDF                          | Working | Tutorial 12. Not tax documents                 |
| Changing the pay wallet, notifications, settings      | Working | Tried on a local copy with the live testnet    |

## Blockchain

| Item                                        | State   | Note                                                                                                                     |
| ------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| BNB Smart Chain testnet only                | Working | Chain 97. The server refuses a payment from another chain                                                                |
| Contract addresses                          | Working | Compared on 28 December with [Zama's registry](https://github.com/zama-ai/protocol-registry/blob/main/testnet.md): equal |
| Confidential transfers with real encryption | Working | Eleven payments in three payrolls on 28 December: [evidence](./docs/TESTNET_EVIDENCE.md)                                 |
| Only payer and payee can decrypt an amount  | Working | Others were refused by Zama: [privacy verification](./PRIVACY_VERIFICATION.md)                                           |
| Explorer links                              | Working | BscScan may first ask visitors to show that they are human                                                               |
| Records compared with the chain             | Working | In the page, and in the background when no page is open                                                                  |
| Never paying twice                          | Partly  | One case no website can prevent: M-01 in [known limitations](./KNOWN_LIMITATIONS.md)                                     |
| Smart-account treasuries                    | Partly  | Automated tests only                                                                                                     |

## Integrations

| Item                         | State   | Note                                                                                               |
| ---------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| Notifications in the app     | Working | Tutorial 13                                                                                        |
| Scheduler and reconciliation | Working | In the database. A free database pauses after a week without visitors                              |
| AI through Groq              | Working | Tutorial 8                                                                                         |
| AI through Claude            | Not run | Needs a paid key                                                                                   |
| Sending email through Gmail  | Partly  | Works for listed test users. **Google has not reviewed the app.** The videos show it not connected |
| WalletConnect                | Not run | Off until a project ID is set                                                                      |

## Not built

Mainnet, contracts of our own, taxes and legal payroll rules, payment without a person, an independent audit.

## Hosting

| Check                                    | Result                                                        |
| ---------------------------------------- | ------------------------------------------------------------- |
| Secrets in the files a browser downloads | None in the 42 files of the public and sign-in pages          |
| Secrets in the repository                | None. Settings are empty in [`.env.example`](./.env.example)  |
| HTTPS only, content policy, no framing   | Yes                                                           |
| Visitors who are not signed in           | Sent to the sign-in page from every workspace address tried   |
| Database updates                         | All in place                                                  |
| Error monitoring                         | Vercel's own logs, without amounts. No separate alarm service |
| Google's return address                  | Set for this site                                             |
