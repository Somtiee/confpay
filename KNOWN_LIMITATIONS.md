# Known limitations

What is not solved as of 27 December 2026, by how much it matters. Nothing here is rated Critical or High
**for test money**. For real salaries, M-01 to M-03 and an independent audit would have to come first.

## Medium

| ID   | Limitation                                                                                                                                                                              | Affected                     | What protects people today                                                                                                      | What would solve it                                             |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| M-01 | **A request left open in a wallet can still be confirmed after a second one was sent.** Then both pay. No website can withdraw a wallet's request                                       | Payments after a lost answer | The page asks to look in the wallet first; the chain is searched before another attempt; an extra payment is recorded and shown | A contract that accepts each payment once. That needs an audit  |
| M-02 | **Amounts entered for payments are readable in the database**, by the employer side and by whoever operates it. The owner's decision. Agreed pay and drafts are encrypted by our server | `payment_items`              | Row level security, tested against other organisations and colleagues                                                           | Encrypting them, with approval checks moved out of the database |
| M-03 | **A wallet cannot show the amount of a confidential payment**, so people rely on our page. Whoever controls the site could show one figure and encrypt another                          | Every confidential payment   | The wallet opens the amount afterwards and compares it. A difference stops the run                                              | Wallets that understand confidential transfers                  |

## Low

| ID   | Limitation                                                                                                                                                                                                               | Affected                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| L-01 | "The full amount arrived" is reported by the payer's browser, because only their wallet can open it. The transfer itself is checked by our server. A dishonest payer could claim it; the person paid would see otherwise | Payment status          |
| L-02 | A treasury that is a smart account is searched for only so far back per try. A day-old lost payment can take several tries, during which no new one is allowed                                                           | Recovery                |
| L-03 | One public BNB Chain server is trusted for what happened on chain                                                                                                                                                        | Settlement              |
| L-04 | Only sign-in, invitations, announcements, email and the copilot have rate limits. Other actions need a session but have none                                                                                             | Server actions          |
| L-05 | The Content Security Policy still allows scripts inside a page, which the framework and wallet extensions need, and any storage bucket in Amazon's Ireland region, where Zama keeps its keys                             | All pages               |
| L-06 | Uploaded files are checked for type and size, not for viruses. They are always downloaded, never opened inside CONFPAY                                                                                                   | Documents               |
| L-07 | No change of encryption key, no automatic deletion of old records, no way for a person to delete an account                                                                                                              | Stored data             |
| L-08 | WalletConnect contains zod 3.22.4, with a high-severity advisory (GHSA-mrhx-c7xc-m3w5): oversized input can exhaust memory. It would affect only the visitor's own browser, and WalletConnect is switched off            | WalletConnect, optional |

## Informational

| ID   | Note                                                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| I-01 | Two technical tables in the private part of the database have no row level security. Nobody signed in has any right to that part's tables                          |
| I-02 | 32 references between tables have no index of their own. It matters only when deleting accounts in bulk                                                            |
| I-03 | The browser files contain the names of server settings, such as `GOOGLE_CLIENT_SECRET`, not their values. The repository is public and lists them anyway           |
| I-04 | Unshielding takes two transactions, and anyone may send the second. If someone else is faster, ours fails and costs a small fee. The money arrives once, correctly |

## Outside our control

- **Zama** runs the token, its encryption network and the relayer. As owner it can change or pause the token, or name
  someone who can read all amounts. `pnpm check:zama` reports if that happens. If its relayer is down, nobody can
  pay or open an amount.
- **Amounts can be guessed** from public deposits and withdrawals. See
  [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md).
- **Google has not reviewed the app.** Until then only listed test users can connect Gmail, for 7 days at a time.
- **The free Supabase plan** pauses a project after a week without use, and payroll preparation with it.
  Missed runs are prepared when it is back.
- **The free AI** allows few questions a minute and may answer wrongly. The cards under each answer come from
  CONFPAY's records.

## Not tested

- An independent security audit.
- Paying on a phone, from a real smart account, or through WalletConnect.
- Safari, Firefox, physical devices and screen readers. All browser tests used Chromium.
- Many users at the same time.
- How Outlook and Apple Mail show the emails. The owner has received emails in Gmail; some of the first went to spam.

## Not built, on purpose

Paying without a person, taxes and legal payroll rules, reading anyone's mail, mainnet.
