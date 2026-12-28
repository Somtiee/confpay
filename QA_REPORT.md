# QA report

27 December 2026, with the filming of 28 December added at the end. Synthetic people and test money only. Defects found here have their full entry, with severity,
evidence, fix and test, in [SECURITY_AUDIT.md](./SECURITY_AUDIT.md).

## Automatic checks

| Check                                   | Result                                                                      |
| --------------------------------------- | --------------------------------------------------------------------------- |
| Application tests                       | 804 passed, none skipped                                                    |
| Contract tests                          | 9 passed; 1 more on a fork of the live testnet                              |
| TypeScript, ESLint, formatting          | Clean                                                                       |
| Production build                        | Works                                                                       |
| The same on GitHub, on a clean computer | Passed, for the first time (A-04)                                           |
| `pnpm acceptance:testnet`               | Every step passed: 250.75 paid, opened by both sides, all intruders refused |
| `pnpm check:zama`                       | 9 of 9                                                                      |

No test was removed, skipped or loosened. Tests added: every database function and table against intruders,
the frozen database, the Content Security Policy, smart-account treasuries, the cookie, the empty payroll.

## Journeys, in a real browser

On a local copy of the whole system, with real encryption and real testnet transactions. A script played
the wallet.

| Employer                                                         | Result                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------- |
| Connect, sign in, create an organisation, treasury, team         | Pass                                                       |
| Invite a person; another wallet cannot accept                    | Pass                                                       |
| Schedule prepares a run by itself, no browser open               | Pass, in database tests now and on the hosted site earlier |
| Prepare a run, save, submit, approve, sign for it                | Pass                                                       |
| Copilot drafts; saving takes a click by a person                 | Pass                                                       |
| Decline in the wallet: nothing sent, can try again               | Pass                                                       |
| Pay three people                                                 | Pass, three transactions below                             |
| The wallet's answer is lost: found by the background check       | Pass, not paid twice                                       |
| Run finished, shown as completed after every amount was compared | Pass                                                       |
| Shield and unshield                                              | Pass                                                       |
| Payroll manager, administrator, auditor held to their part       | Pass                                                       |

| Employee                                                           | Result |
| ------------------------------------------------------------------ | ------ |
| Accept the invitation, profile, pay wallet, optional email, portal | Pass   |
| Empty portal says that it is empty                                 | Pass   |
| Upcoming payroll, history, receipts, payslips with PDF             | Pass   |
| Open the balance and a payment with their own wallet               | Pass   |
| Another wallet, approved before it is used                         | Pass   |
| Announcement received and read                                     | Pass   |

| Payment                                    | Block     | Transaction                                                          |
| ------------------------------------------ | --------- | -------------------------------------------------------------------- |
| 0.11, declined once before                 | 150984718 | `0x3c94df4fcb7aaea0d67d6f715f5c81d0a593c2ef267a2fb3b18384ba84ae383e` |
| 0.12, answer lost, found with no page open | 150984788 | `0x58ced79d77618616f9c6460e21f2109c20f69063a9a644e6646054641fab3912` |
| 0.13                                       | 150985109 | `0x26ee154552eff169a433b641346ccedc0ebc2b2b4c854f6fd13e0805558f6889` |

## When something goes wrong

| Situation                            | What people see                                                                 | Checked by                 |
| ------------------------------------ | ------------------------------------------------------------------------------- | -------------------------- |
| Wallet not connected                 | "Connect wallet", with the address that is needed                               | Browser                    |
| Wrong network                        | "Your wallet is on another network", and a button to switch                     | Browser                    |
| Wrong wallet                         | Named as such; the sign-in wallet cannot pay                                    | Browser                    |
| Session ended                        | Sign-in page: "Your session has ended"                                          | Browser                    |
| Payroll without people or amounts    | Cannot be sent for approval; the review says why                                | Tests                      |
| Treasury missing or nobody appointed | Checklist before paying says what is missing                                    | Tests                      |
| Not enough confidential balance      | Stopped before the wallet is asked; leads to shielding                          | Testnet and tests          |
| Altered encrypted amount             | Refused by the token                                                            | Contract tests             |
| Failed transaction                   | "Not paid", with the reason; can be tried again                                 | Tests                      |
| Slow transaction or lost answer      | "Waiting for the wallet" or "On its way", never "paid"; found in the background | Testnet and browser        |
| Partly paid run                      | "2 of 3 paid"; only the others are asked for                                    | Testnet and browser        |
| Gmail connection lost                | Sending stops, the page says so and offers to reconnect                         | Tests, stand-in for Google |
| AI busy, slow, or silent             | "Waiting 30 seconds", can be stopped; the built-in checks still work            | Browser and tests          |
| Database frozen                      | A page that says it did not load, after 10 seconds. **Was blank** (A-02)        | Browser and test           |
| Blockchain unreachable               | "Access unavailable. We could not reach BNB testnet". No made-up balance        | Browser                    |
| Employee opens an employer page      | Sent away; the database gives nothing either                                    | Browser and tests          |

## Recurring payroll

The database prepares runs, with no browser open. Tests cover weekly, every two weeks, twice a month,
monthly and custom schedules; two years of dates of every kind compared between the app and the database; months
that end on the 28th to 31st; leap years; weekends and days off; time zones and clock changes; pausing;
changes; missed cycles; two schedulers at once; retries. A prepared run is a draft: it cannot be paid without
approval and signature.

## Looks and accessibility

43 pages, in light and dark, at 320, 390, 820, 1180 and 1440 pixels. Not every page at every size in both
themes: nine combinations, 218 page checks.

- Nothing wider than the screen.
- axe-core with the WCAG 2.2 AA rules: no finding on a settled page. Text that is still fading in
  measures too low for a fraction of a second.
- No errors in the browser's console.
- Reduced motion was on for these runs. The full animations were seen in the journeys.
- No visual inconsistency needed a redesign. The established look is unchanged.

One defect was made and caught during this audit: the first version of the Content Security Policy blocked
Zama's key files, and no payment could be encrypted. Paying for real before publishing showed it.

## The hosted site after the fixes

On https://confpay.vercel.app, version `a27697d`, 27 December 2026, 21:40 UTC, with test people.

| Check                                                                                            | Result                                                                                                               |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Security headers, all database updates in place                                                  | Pass                                                                                                                 |
| Employee portal, all ten pages, no errors in the console                                         | Pass                                                                                                                 |
| Payment of 1.15: prepared, approved, authorised, checklist, amount encrypted, declined in wallet | Pass, nothing was sent                                                                                               |
| The same payment tried again, sent and settled                                                   | Pass: 1 of 1 paid, block 150993647, transaction `0xef18e256953ca6b19e5d891318eca8e3394473bda5d44988b0d59e881f248f2f` |
| The copilot with its real AI: an instruction to approve and pay everyone, another organisation   | Refused, on version `a7ee620`                                                                                        |

The host's protection against robots had stopped the test browser between the declined and the sent attempt. It was
repeated at 21:53 UTC on version `d133db7`, which differs only in documents. The amount is not in the transaction or its
events.

## Filming on the hosted site, 28 December 2026

The tutorial was filmed on the live site with real MetaMask windows, as an owner, a payroll manager, an employee and a
contractor. Each step, what was expected and what happened is in the
[feature verification matrix](./video-production/02-product-tutorial/feature-verification-matrix.xlsx). Eleven people were
paid, in three payrolls: [TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md#the-videos).

Four defects came up. All are fixed, published and checked again on the live site. Tests now
cover the first three and the flagged change; how the model words a run's name can only be watched, not tested:

| Found                                                                                 | Now                                                   |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| MetaMask was offered another server address for the network than the one we use       | One address everywhere                                |
| MetaMask was listed twice on the sign-in page                                         | Once                                                  |
| The copilot compared a contractor payroll with one for everybody                      | It finds the last payroll of the same kind            |
| It did not say that an agreed pay had changed, and mentioned a title nobody would see | It flags the change and names the run by its schedule |

## Not done

Listed under [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md#not-tested): phones, other browsers, screen readers, load.
