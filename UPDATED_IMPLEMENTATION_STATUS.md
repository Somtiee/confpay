# Implementation status after the audit

27 December 2026, after Prompt 11. The full list of what exists, and how each part was checked when it was
built, is in [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md). This page is about what works now, what
the audit changed, and what is open.

## What works

| Area                                        | State | Seen working                                                  |
| ------------------------------------------- | ----- | ------------------------------------------------------------- |
| Wallet sign-in, both onboardings, roles     | Works | Browser, again in this audit                                  |
| Several organisations per person            | Works | Browser, again in this audit                                  |
| Workforce, invitations, documents           | Works | Browser and tests                                             |
| Schedules that prepare payroll              | Works | Hosted scheduler; tests                                       |
| Payroll: prepare, approve, sign, pay        | Works | Real encrypted payments on BNB testnet, again in this audit   |
| Recovery after a lost answer                | Works | Real payment, again in this audit. Smart accounts: tests only |
| Shield and unshield                         | Works | Real transactions, again in this audit                        |
| Employee portal, balance, payslips          | Works | Browser, with real decryption, again in this audit            |
| Copilot with AI                             | Works | Real AI on the hosted site, again in this audit               |
| Email through Gmail (optional)              | Works | The owner's real account; Google's own review is open         |
| WalletConnect (optional)                    | Off   | Built, never run against its network                          |
| Claude as the copilot's AI (optional, paid) | Off   | Built, never run with a real key                              |

## What the audit changed

| Before                                                       | Now                                    |
| ------------------------------------------------------------ | -------------------------------------- |
| A smart-account treasury could pay twice after a lost answer | Its earlier payment is found first     |
| A frozen database left a blank page                          | A message after 10 seconds             |
| Pages could contact any address                              | Only the ones CONFPAY needs            |
| The automatic checks never ran on GitHub                     | They run on every push                 |
| One cookie was not limited to encrypted connections          | It is                                  |
| The error page promised that nothing was paid                | It asks to check first                 |
| The privacy setting and policy left things out               | Both are complete                      |
| The copilot drafted a payroll for nobody                     | It says that nobody is in the schedule |
| Small buttons in the schedule form could start it too early  | Only "Start this schedule" does        |
| The email step asked again after an address was confirmed    | It says that the address is set up     |

No feature was removed, no design was changed, and the database needs no update.

## Open

Nothing Critical or High for test money. Three Medium, eight Low and four Informational points are in
[KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md). An independent audit has not been done.

## Reports

- [SECURITY_AUDIT.md](./SECURITY_AUDIT.md): what was attacked, found and fixed
- [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md): what the blockchain shows, and what not
- [QA_REPORT.md](./QA_REPORT.md): journeys, failures, screens
- [PERFORMANCE_REPORT.md](./PERFORMANCE_REPORT.md): speed and size
- [DEPLOYMENT_READINESS.md](./DEPLOYMENT_READINESS.md): ready for what, and what comes before more
- [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md): what is not solved
