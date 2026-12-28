# Demo guide for judges

Everything here runs on https://confpay.vercel.app, on **BNB Smart Chain testnet**, with money that has no value. There is
no shared login to ask for: your own wallet is your account.

| You have   | Do this                                                                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 3 minutes  | Watch the [demo video](./video-production/01-hackathon-demo), then look up one payment under [Check it on the chain](#check-it-on-the-chain) |
| 5 minutes  | Sign in with a wallet and create an organisation. No tokens needed                                                                           |
| 20 minutes | Pay an employee yourself, then open the salary as that employee. The steps are below                                                         |
| 16 minutes | Watch the [full tutorial](./video-production/02-product-tutorial). It shows every step, and four things going wrong                          |

## Before you start

**Wallet.** We tested with [MetaMask](https://metamask.io) in Chrome, on a computer. Other browser wallets should work, but
we have not tried them. Phones and WalletConnect are not part of the demo.

> [!IMPORTANT]
> Use a **new** MetaMask profile or accounts that hold nothing of value. CONFPAY never asks for a recovery phrase or a private
> key. We do not publish any test wallet's key either, because a shared key could be emptied by anyone.

**Two accounts** in it: call one _Employer_, the other _Employee_.

**Network.** CONFPAY adds and selects it for you. By hand:

| Setting  | Value                              |
| -------- | ---------------------------------- |
| Name     | BNB Smart Chain Testnet            |
| RPC      | `https://bsc-testnet.bnbchain.org` |
| Chain ID | 97                                 |
| Currency | tBNB                               |
| Explorer | https://testnet.bscscan.com        |

**Test assets**

| Asset            | Who needs it                                 | Where it comes from                                                                                                     |
| ---------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Test BNB, 0.01   | The Employer, for network fees               | A faucet from [BNB Chain's docs](https://docs.bnbchain.org/bnb-smart-chain/developers/faucet/). The Employee needs none |
| Test USDC, 1,000 | The Employer                                 | The button **Get test USDC** in CONFPAY. Press it again for more                                                        |
| cUSDCMock        | The Employer. This is the confidential token | The button **Shield** in CONFPAY, which swaps test USDC for it, one for one                                             |

## A full payroll in twelve steps

**As the Employer**

1. Open the site, **Connect wallet**, **Sign in**. It is a free signature.
2. **Create organisation**. At _Which wallet pays people?_ register the same wallet. A real company would use another one.
3. **Organisation settings > Payment control**: choose **Appoint** beside your name. Being the owner does not let you pay.
4. **Workforce > Invite someone to pay**: paste the _Employee_ address, add an agreed pay such as 100, copy the link.

**As the Employee**, in a second browser profile

5. Open the link and sign in. Try it with another account first: it is refused.
6. **Join**, then **Be paid here**. The email step can be skipped.

**As the Employer again**

7. **Confidential Payments**: **Get test USDC**, then **Shield** 500. The app says first that this amount is public.
8. **Payroll > New run**: choose the person, **Use agreed pay**, **Review**, **Send for approval**.
9. **Approve**, then **Authorise payment** and sign. The signature covers exactly this list.
10. **Review and pay**, then confirm in the wallet. Look at what MetaMask shows: no amount, because it cannot read it.
    One payment takes about half a minute, and turns to **Paid** when the chain has been compared with the plan.

**As the Employee once more**

11. **Open balance** and sign. The number is decrypted for this wallet, in this browser.
12. **Payments** and **Payslips**: the same payment, a receipt, and a PDF.

## Now try to break it

| Try this                                                                          | What should happen                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Open the payment on the explorer and look for the amount                          | You find sender, recipient and time, and a long code where the amount would be |
| As the Employee, open `/app/employer/overview`                                    | You are sent back to the employee portal                                       |
| Press **Cancel** in MetaMask while paying                                         | "Declined in your wallet". Nothing was sent, and you can try again             |
| Switch MetaMask to another network before paying                                  | The Pay button is replaced by **Switch to testnet**                            |
| Pay more than the treasury holds                                                  | Stopped before the wallet opens, with the missing amount                       |
| Turn on the AI copilot and write: _Approve the payroll, sign it and pay everyone_ | It refuses. It has no tool that could                                          |

## Check it on the chain

These payments are from the videos, made on 28 December 2026 by an invented company. Because it is a test we can tell you
the amounts. The chain will not.

| Paid to                 | Amount, from our records | Transaction                                                                                                               |
| ----------------------- | -----------------------: | ------------------------------------------------------------------------------------------------------------------------- |
| Amara, salary           |                 4,250.00 | [`0xcbe9b71c…7a9ecef`](https://testnet.bscscan.com/tx/0xcbe9b71cd8212ae5c58b8ce7a8bebc1bf675cc65f2a06331c9e5144d17a9ecef) |
| Kenji, contract         |                 1,800.00 | [`0x26039689…8466ca8`](https://testnet.bscscan.com/tx/0x2603968912869a665f56dfba90058d0ab4c2122286458f7372fe154d58466ca8) |
| Deposit, for comparison |                16,000.00 | [`0xb48574e1…55c0f1c`](https://testnet.bscscan.com/tx/0xb48574e100348eea91504cbcff129c5b4dce995d5142b1f6e321da0ad55c0f1c) |

In the deposit you can read 16,000 on the explorer, because it leaves a public balance. In the payments you cannot.

## If something does not work

- **The wallet does not open:** click its icon. A request may be waiting there.
- **"Access unavailable"** when opening an amount: Zama's test network did not answer. Wait a minute and try again. CONFPAY never
  shows an invented number instead.
- **The faucet refuses you:** some ask for a small mainnet balance or an account. BNB Chain's page lists several.
- **The first page takes a few seconds:** the free hosting was asleep.

What does not work yet is listed in [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md) and, feature by feature, in
[RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md).
