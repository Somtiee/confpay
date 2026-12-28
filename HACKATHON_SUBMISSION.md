# Hackathon submission

> **State on 28 December 2026: prepared, not submitted.** Two links below can only be made by the project's owner.
> Deadline: **15 January 2027, 23:59 UTC**, on [HackQuest](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).

|         |                                            |
| ------- | ------------------------------------------ |
| Project | **CONFPAY**                                |
| Tagline | Confidential Payroll. Intelligent Payouts. |
| Event   | BNB Chain Privacy Hackathon                |
| Track   | Zama: Confidential Onchain Finance         |
| Network | BNB Smart Chain testnet, chain ID 97       |

## The four links HackQuest asks for

| Link             | Address                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project codebase | https://github.com/Somtiee/confpay                                                                                                                |
| App website      | https://confpay.vercel.app                                                                                                                        |
| X post           | **To add** after publishing [the prepared thread](./submission/X_THREAD.md)                                                                       |
| Video pitch      | **To add** after uploading [`CONFPAY_HACKATHON_DEMO.mp4`](./video-production/01-hackathon-demo), for example to YouTube as "Unlisted" or "Public" |

## Short description

For the form's text field:

> CONFPAY is a wallet-native confidential payroll and intelligent payout platform powered by Zama FHE on BNB Chain. On a
> public blockchain, paying salaries publishes them: rivals can poach, colleagues compare, and anyone can watch the
> treasury. CONFPAY encrypts each amount in the payer's browser. The confidential token updates balances without reading
> them, and on the chain only the payer and the person paid can open the figure. Around that sits a full payroll product: wallet-bound
> invitations, recurring schedules, separate approval and signature, an AI copilot that can prepare but never pay, and an
> employee portal with paydays and payslips. It is live on BNB Smart Chain testnet.

## Problem

| Situation                     | What goes wrong when pay is public                      |
| ----------------------------- | ------------------------------------------------------- |
| Rivals want your people       | They read what you pay, and offer a little more         |
| Colleagues compare pay        | Jealousy on one side, complacency on the other          |
| Strangers watch your treasury | Suppliers, investors and rivals see when money runs low |
| Contracts become benchmarks   | Each negotiation starts from what someone else was paid |
| High earners become targets   | Scammers sort the list by amount                        |

## Solution

Amounts and balances are encrypted with fully homomorphic encryption. Nothing about the way a company pays has to change:
it prepares, approves and signs, and each person gets their own transaction and their own payslip.

**For** companies and DAOs that pay in stablecoins, teams in several countries, finance teams that need controls, and the
employees and contractors they pay.

## Judging criteria

**Use case.** Payroll is the case where public amounts do the most harm, and where most of the record can stay public without
harm. Without confidentiality the product would have no reason to exist.

**Confidentiality design.**

| Information                                 | Public | Encrypted on chain | Who can open it                                |
| ------------------------------------------- | :----: | :----------------: | ---------------------------------------------- |
| Amount of a payment                         |        |        Yes         | The paying treasury wallet and the person paid |
| Balance of the treasury                     |        |        Yes         | The treasury wallet                            |
| Balance of an employee                      |        |        Yes         | That employee's wallet                         |
| Sender, recipient, time, token, network fee |  Yes   |                    | Everyone                                       |
| Amounts shielded or unshielded              |  Yes   |                    | Everyone                                       |

Decryption takes an EIP-712 signature by a wallet that the token's access list names. We made four other parties ask Zama for
figures that are not theirs. All were refused: [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md).

Two honest limits. The payroll team also sees amounts, because CONFPAY keeps what they type in its own database, and so
could whoever operates it. And this is confidentiality, not anonymity: who paid whom stays visible.

**Functionality.** The whole journey was filmed on the live site: sign-in, organisation, invitations, CSV import, schedule,
copilot, approval, signature, payment, failure, retry, employee portal. 804 automated tests, and 10 contract tests.

**User experience.** An encrypted figure is always shown as a seal with its state: encrypted, requesting access, decrypting,
available, or unavailable. No figure is ever made up. No password, no email needed, light and dark, down to 320 pixels.

**Mainnet readiness.** Not ready for real salaries, and it says so. The path is written down: an independent audit, three
named weaknesses to close, then a paid database, a second blockchain server and monitoring.
[DEPLOYMENT_READINESS.md](./DEPLOYMENT_READINESS.md), [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md).

## Zama integration

- `@zama-fhe/sdk` in the browser: encrypting inputs with their proof, confidential transfers, shielding, unshielding, and
  decryption by permission.
- Zama's registered **cUSDCMock**, an ERC-7984 confidential token.
- A confidential transfer that the balance does not cover succeeds and moves zero. So CONFPAY opens each amount after it
  arrived, and only then says "Paid".

## Contracts

**CONFPAY deploys no contract of its own, on purpose.** Money goes from the treasury straight to each wallet through Zama's token:
no pool, no vault, no key of ours in between, and no unaudited contract holding salaries. `contracts/` holds the
Foundry tests that check how the token behaves.

| Contract                   | Address on BNB Smart Chain testnet                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| cUSDCMock                  | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDCMock, the public token | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |
| Zama access list           | [`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36) |
| Zama FHEVM executor        | [`0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08) |

All four match [Zama's public registry](https://github.com/zama-ai/protocol-registry/blob/main/testnet.md).

## Transaction evidence

From the filmed payroll on 28 December 2026, with an invented company. More in [TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md).

| What                                                       | Transaction                                                                                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Deposit of 16,000: the amount is readable                  | [`0xb48574e1…55c0f1c`](https://testnet.bscscan.com/tx/0xb48574e100348eea91504cbcff129c5b4dce995d5142b1f6e321da0ad55c0f1c)   |
| Salary to an employee: the amount is not                   | [`0xcbe9b71c…7a9ecef`](https://testnet.bscscan.com/tx/0xcbe9b71cd8212ae5c58b8ce7a8bebc1bf675cc65f2a06331c9e5144d17a9ecef)   |
| Paid after a declined request, without paying anyone twice | [`0x7e89b118…13047d7`](https://testnet.bscscan.com/tx/0x7e89b118a0e03fc68ff64b0f9a8d71cb4bc57b54efa0783942acd4bd913047d7)   |
| From a run that the copilot drafted and people approved    | [`0xda372fd6…3ec737edf`](https://testnet.bscscan.com/tx/0xda372fd641ca0d20f8aa4dcb6af0551011dae27e1939068ed0064193ec737edf) |

## Architecture and features

Next.js and TypeScript on Vercel, Postgres with row level security at Supabase, and the scheduler inside the database. Signing and
encryption happen in the user's browser; the server never holds a wallet key. See [ARCHITECTURE.md](./ARCHITECTURE.md),
the [README](./README.md) for all features, and [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md) for what the copilot can and cannot do.

## Known limitations

Testnet only. Not independently audited. Depends on Zama's test network. One wallet confirmation per person. Gmail works for
listed test users until Google has reviewed the app. No taxes. Not tested on phones or in Safari and Firefox. The full list is in
[KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md), feature by feature in [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md).

## Before pressing Submit

- [ ] Register for the hackathon on HackQuest with your own account.
- [ ] Upload the demo video, watch it once in a private window, and put its link above.
- [ ] Publish the X thread and put the link to its first post above.
- [ ] Open the live site in a private window.
- [ ] Choose the track **Zama: Confidential Onchain Finance**.
- [ ] Submit before 15 January 2027, 23:59 UTC. Do not wait for the last day.
