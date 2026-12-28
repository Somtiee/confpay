# Deployment readiness

28 December 2026, for https://confpay.vercel.app.

**Ready as a testnet demonstration. Not ready for real money**, and not independently audited.

| Requirement                             | State                    | Evidence                                                                            |
| --------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------- |
| Application builds                      | Yes                      | Locally, on GitHub and at Vercel                                                    |
| TypeScript and lint                     | Yes                      | [QA_REPORT.md](./QA_REPORT.md)                                                      |
| Critical tests                          | Yes                      | 804 and 10 contract tests                                                           |
| Real Zama transfers on BNB testnet      | Yes                      | Eleven more on 28 December, on the hosted site                                      |
| The person paid can open the amount     | Yes                      | [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md)                                |
| No unauthorised financial access        | Yes, in everything tried | [SECURITY_AUDIT.md](./SECURITY_AUDIT.md)                                            |
| Payments are carried out safely         | Yes, with M-01 open      | [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md)                                      |
| Failures are handled                    | Yes                      | 16 situations in [QA_REPORT.md](./QA_REPORT.md)                                     |
| Recurring payroll is prepared by itself | Yes                      | The hosted scheduler did, on 27 December; database tests                            |
| The copilot really works                | Yes                      | A real AI answered on the hosted site and refused to approve, pay or change roles   |
| Employee portal complete                | Yes                      | Journey in [QA_REPORT.md](./QA_REPORT.md)                                           |
| Gmail is optional and works             | Yes, for test users      | The owner connected a real account and received emails. Google's review is not done |
| Works on every size, in both themes     | Yes, in Chromium         | 320 to 1440 pixels                                                                  |
| Independent audit                       | **No**                   | None has been done                                                                  |

## How it is set up

- **Vercel** publishes every push to the branch. Automatic checks run on GitHub at the same time and do not hold
  back a bad version.
- **Settings** at Vercel: the Supabase address and its two keys, the encryption key, the AI key, and
  Google's two values. None is in the repository. **If the encryption key is lost, agreed pay,
  drafts and documents cannot be read again.** Keep a copy in a password manager.
- **Database:** 12 updates so far. The nine that change existing data or rules have a way back, tested on
  a copy. This audit needed no update.
- **Security headers:** Content Security Policy, HTTPS only, no framing, no type guessing. Seen on the hosted site.
- **Going back:** in Vercel, open Deployments, choose the earlier one, Instant Rollback.

## Before the hackathon closes on 15 January 2027

1. Keep a little test BNB in the treasury wallet.
2. Open the site at least once a week. The free database pauses otherwise.
3. If the demonstration uses Gmail: reconnect it when it is older than 7 days.
4. Replace any secret that was ever shared in a chat or a screenshot.
5. Rehearse one payment. Zama's test network has to be up.

## Before real money

1. An independent audit of the application and of the way it uses Zama.
2. Close M-01 to M-03 in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md).
3. A paid database with backups and tested restoring, a second blockchain server, and monitoring.
4. Google's review, legal and tax advice, and a data protection review.
