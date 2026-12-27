<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/confpay-dark.png">
  <img src="public/brand/confpay-light.png" alt="CONFPAY" height="96">
</picture>

# Confidential Payroll. Intelligent Payouts.

**Pay a whole team on BNB Chain without showing the world what anyone earns.**

[**Open the live app**](https://confpay.vercel.app) ·
[Try it yourself](#try-it-yourself) ·
[How a payment works](#how-a-payment-works) ·
[Proof on chain](#proof-on-chain) ·
[Run it locally](#run-it-locally)

[![CI](https://github.com/Somtiee/confpay/actions/workflows/ci.yml/badge.svg)](https://github.com/Somtiee/confpay/actions/workflows/ci.yml)
![Network: BNB Smart Chain testnet](<https://img.shields.io/badge/network-BNB_testnet_(97)-1b5cff>)
![Encryption: Zama Protocol](https://img.shields.io/badge/encryption-Zama_FHE-1b5cff)
![Status: testnet only, not audited](https://img.shields.io/badge/status-testnet_only,_not_audited-6b7280)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/payroll-paid-dark.webp">
  <img src="docs/images/payroll-paid-light.webp" alt="A finished payroll: five people paid 15,000.00 cUSDCMock in five confidential transactions" width="100%">
</picture>

<sub>A real payroll on BNB testnet. The company and its people are made up; the five transactions are not:
<a href="#proof-on-chain">look them up</a>.</sub>

</div>

## The problem

Pay salaries on a public blockchain and everyone can read them: colleagues, competitors, anyone with a
block explorer. That one fact keeps payroll off chain.

CONFPAY encrypts the amount **before it leaves the payer's browser**, with
[fully homomorphic encryption by Zama](https://docs.zama.org/protocol). The token adds and subtracts
without ever decrypting. Only the payer and the person paid can open the figure, each with their own wallet.

Around that sits what payroll needs: people, schedules, approvals, payslips, and an AI copilot that
prepares the work and cannot touch the money.

| What you get                |                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| 🔒 **Confidential amounts** | Real ERC-7984 transfers on BNB testnet. No mock-up: every payment has a transaction you can check |
| 🗓️ **Recurring payroll**    | Weekly to monthly. Runs prepare themselves, also with no browser open, and then wait for a person |
| ✅ **Real controls**        | Six roles, one or more approvals, and a signature from someone the owner appointed                |
| 🤖 **AI Payout Copilot**    | Answers questions, finds problems, drafts payroll. It has no tool that approves, signs or pays    |
| 👛 **No passwords**         | A wallet signature signs people in. An email address is optional                                  |
| 📱 **An employee portal**   | Balance, payments, paydays and payslips, on any screen, in light and dark                         |

## What stays private

| On the blockchain                                          | The payer | The person paid | Everyone else |
| ---------------------------------------------------------- | :-------: | :-------------: | :-----------: |
| **How much** was paid                                      |    Yes    |       Yes       |    **No**     |
| What the **payer** holds in confidential money             |    Yes    |     **No**      |    **No**     |
| What the **person paid** holds                             |  **No**   |       Yes       |    **No**     |
| Who paid whom, when, with which token                      |    Yes    |       Yes       |      Yes      |
| Amounts deposited into the confidential token or withdrawn |    Yes    |       Yes       |      Yes      |

**CONFPAY hides how much, not who or when. It does not make anyone anonymous.** Amounts typed into CONFPAY
are also kept in its database for the payroll team. [CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md) has the
full picture, and [PRIVACY_VERIFICATION.md](./PRIVACY_VERIFICATION.md) takes a real payment apart to check it.

## The flow

```mermaid
flowchart LR
    A["🏦 <b>Fund</b><br/>Shield test USDC<br/><i>public</i>"] --> B["🗓️ <b>Prepare</b><br/>Schedule, by hand<br/>or with the copilot"]
    B --> C["👀 <b>Review</b><br/>People, amounts,<br/>warnings"]
    C --> D["✅ <b>Approve</b><br/>By the right<br/>people"]
    D --> E["✍️ <b>Authorise</b><br/>Signature of an<br/>appointed wallet"]
    E --> F["🔒 <b>Pay</b><br/>Encrypted, then<br/>treasury signs"]
    F --> G["👛 <b>Receive</b><br/>Opened by their<br/>own wallet"]
```

Preparing is never paying. An approval is not a signature, and the wallet that signs people in cannot pay
unless it is also the treasury.

---

## Try it yourself

You can play both sides, employer and employee, on the [live app](https://confpay.vercel.app). Nothing here
costs real money.

**You need**

- A desktop browser with [MetaMask](https://metamask.io) and **two accounts** in it: one for the employer, one for
  the employee.
- A little **test BNB** in the employer account, for network fees. Get it from a faucet listed in
  [BNB Chain's docs](https://docs.bnbchain.org/bnb-smart-chain/developers/faucet/). One payment costs about
  0.00006, so 0.01 is plenty. The employee needs none.

CONFPAY offers to switch MetaMask to BNB Smart Chain testnet when it is needed.

### Part 1: the employer

#### 1. Sign in with your wallet

Open [confpay.vercel.app](https://confpay.vercel.app), choose **Connect wallet**, pick MetaMask, then
**Sign in**. You sign a message. It is free and moves nothing.

<img src="docs/images/1-sign-in.webp" alt="Sign-in page with a connected wallet" width="760">

#### 2. Create your organisation and register the treasury

Choose **Create organisation** and answer the short questions. At **Which wallet pays people?**, connect the wallet
that will pay and choose **Register as treasury**. For a test it can be the one you signed in with.

<img src="docs/images/2-treasury.webp" alt="Registering the treasury wallet" width="560">

Then open **Organisation settings > Payment control** and choose **Appoint** beside your name. That lets you
authorise payments. Being the owner is not enough, on purpose.

#### 3. Invite someone to pay

**Workforce > Invite someone to pay.** Paste the address of your **second** MetaMask account, add a name and
choose **Create invitation**. Copy the link; you need it in Part 2.

Only that wallet can accept it. For a whole team, **Import a list** takes a CSV file.

<img src="docs/images/3-invite.webp" alt="Inviting an employee by wallet address, with their agreed pay" width="460">

> [!IMPORTANT]
> Do [Part 2, steps 1 and 2](#part-2-the-employee) now. Someone can be paid once they have joined and chosen
> where their pay goes.

#### 4. Get test money and shield it

**Confidential Payments > Connect wallet > Get test USDC.** That gives you 1,000, with no value. Then **Shield**
turns it into a confidential balance. This deposit is public, and the app says so first.

<img src="docs/images/4-shield.webp" alt="Shielding 40,000 test USDC, with what is public and what stays private" width="380">

#### 5. Prepare a payroll

There are three ways, and all of them end in the same draft:

- **By hand:** **Payroll > New run**. Choose people, enter amounts, review.
- **On a schedule:** **Recurring schedules > New schedule**. The calendar shows each payday and when its run
  will be prepared.
- **With the copilot:** ask it to prepare the upcoming payroll. You save the draft yourself.

For your first try, make one by hand.

<img src="docs/images/5-schedule.webp" alt="A monthly schedule with its pay dates in a calendar" width="760">

The review shows the total and everything that would stop a payment, such as a missing wallet or amount.

<img src="docs/images/6-review.webp" alt="A run prepared by its schedule, with five amounts and the checks beside them" width="760">

#### 6. Approve, then authorise

Choose **Send for approval**, then **Approve**. An organisation can ask for more than one approval, and that whoever
sent the run may not approve it.

<img src="docs/images/7-approve.webp" alt="A run that waits for approval" width="760">

Then choose **Authorise payment** and sign. The signature covers exactly this list. If an amount or an address
changes afterwards, it no longer counts.

#### 7. Pay

With the treasury wallet connected, choose **Review and pay**, check the list and **Continue to my wallet**.

<p>
  <img src="docs/images/8-confirm.webp" alt="The last check before paying: people, addresses, fee, what is public" height="430">
  <img src="docs/images/9-paying.webp" alt="Two of five paid while the third amount is encrypted" height="430">
</p>

Each person is a separate transaction that your wallet confirms, about half a minute each. It says **Paid** only when
the transaction is final **and** the treasury wallet has opened the amount and found it complete.

### Part 2: the employee

Use another browser profile or a private window with MetaMask allowed, and your second account.

<table>
  <tr>
    <td width="33%"><img src="docs/images/employee-join.webp" alt="Joining the organisation"></td>
    <td width="33%"><img src="docs/images/employee-portal.webp" alt="The employee portal with an encrypted balance"></td>
    <td width="33%"><img src="docs/images/employee-balance.webp" alt="The same balance, opened: 4,250.00"></td>
  </tr>
  <tr>
    <td valign="top"><b>1. Join.</b> Open the link, choose <b>Sign in to accept</b>, then <b>Join</b>. Another wallet is refused.</td>
    <td valign="top"><b>2. Choose where to be paid.</b> Choose <b>Be paid here</b>. The email step can be skipped. The portal opens with the next payday, if there is a schedule.</td>
    <td valign="top"><b>3. Open your balance.</b> After you are paid: <b>Connect wallet</b>, <b>Open balance</b>, sign. It is free. The figure comes from the blockchain, and CONFPAY's server never gets it.</td>
  </tr>
</table>

Then look at **Payments**, where each amount opens the same way, and **Payslips**, with a PDF for each payroll.

**Now try to break in.** Open the employee's payment on [BscScan](https://testnet.bscscan.com): the amount is not there.
Or open `/app/employer/overview` as the employee.

### The AI Payout Copilot

Its checks work with one click and without any AI: the upcoming payroll, unusual changes, missing wallets, duplicates,
failed payments, a summary. To ask in your own words, an owner turns the AI on first.

<img src="docs/images/copilot-dark.webp" alt="A payroll summary by the copilot, and the list of what it can never do" width="760">

What happens if someone tries to talk it into paying? This is the real model on the live site:

<img src="docs/images/copilot-refuses.webp" alt="The copilot refuses to approve payroll, change roles or show salaries" width="480">

That is not only good manners. **No tool it has can approve, sign, pay or change a role**, and a test fails if its
code ever imports one that does. Names, wallet addresses and amounts from the records are not sent to the AI
provider; what you type is. [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md) explains how.

<details>
<summary><b>More screens</b>: workforce, reports, the employee portal on a desktop</summary>

<img src="docs/images/workforce.webp" alt="Workforce: five people, all ready to be paid" width="760">

<img src="docs/images/reports.webp" alt="Reports: what payroll has cost, by month and department" width="760">

<img src="docs/images/employee-portal-dark.webp" alt="Employee portal on a desktop, in dark mode" width="760">

</details>

### If something goes wrong

| What you see                      | What to do                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Your wallet is on another network | Choose **Switch to testnet**                                                                                 |
| Switch it to the treasury wallet  | Change the account in MetaMask to the one you registered as treasury                                         |
| Not enough confidential balance   | **Confidential Payments > Shield**                                                                           |
| Declined in your wallet           | Nothing was sent. Pay again when you are ready                                                               |
| Waiting for the wallet            | Look in MetaMask first. If its answer got lost, CONFPAY searches the blockchain before it allows another try |
| Access unavailable                | Zama's test network or BNB testnet did not answer. No figure is made up. Try again later                     |

---

## How a payment works

```mermaid
sequenceDiagram
    autonumber
    actor P as Payer's browser and wallet
    participant C as CONFPAY server
    participant Z as Zama
    participant T as Confidential token<br/>on BNB testnet
    actor R as Person paid

    P->>C: May I pay this item?
    Note over C: Approved? Authorised? Right wallets?<br/>No other attempt? Then it reserves it
    C-->>P: Yes, attempt 1
    P->>P: Encrypt the amount
    P->>Z: Check the encrypted amount and its proof
    Z-->>P: Signed
    P->>T: confidentialTransfer(to, encrypted amount)
    T->>T: Compare, subtract and add on encrypted values
    P->>C: Transaction hash
    C->>T: Final? From this token? Between these two wallets?
    P->>Z: Open what really moved
    Z-->>P: Amount, for this wallet only
    P->>C: It is what was owed
    Note over C: Only now: Paid
    R->>Z: Open my amount
    Z-->>R: Amount, for this wallet only
```

The last comparison matters. A confidential transfer that the balance cannot cover **succeeds and moves zero**, so a
green tick on a block explorer proves nothing. CONFPAY opens the amount before it says "Paid".

**Nobody is paid twice for one item:** the database allows one live attempt per person, a lost answer is searched for
on chain first, and paid people cannot be sent again. The [one case](./KNOWN_LIMITATIONS.md) that no website can
prevent is written down.

## Proof on chain

The payroll in the pictures, paid through the app on 27 December 2026. Because it is a test, we publish what the chain hides:

| Paid to        | Amount, from our records | Transaction on BscScan                                                                                                   |
| -------------- | -----------------------: | ------------------------------------------------------------------------------------------------------------------------ |
| Amara Okafor   |                 4,250.00 | [`0x35a83eb6…513f37`](https://testnet.bscscan.com/tx/0x35a83eb64fee8431f3648119f784461db662372a0765efa06b0071cc62513f37) |
| Kenji Watanabe |                 3,600.00 | [`0x5c168d2c…71b70b`](https://testnet.bscscan.com/tx/0x5c168d2cc14f071e804dadee829c600b2a28cdca9ee8ef70cc705adde471b70b) |
| Lena Fischer   |                 2,400.00 | [`0xbc9022cd…afce70`](https://testnet.bscscan.com/tx/0xbc9022cdc9b3b0171ec45c028851b900983836c17169460672d9022cd2afce70) |
| Tunde Bello    |                 2,900.00 | [`0xee30197c…cbf195`](https://testnet.bscscan.com/tx/0xee30197ccadc13cd4658345d37a7abb61e0661f807c290c45b59d678cacbf195) |
| Sofia Marques  |                 1,850.00 | [`0x2bbd3520…293ba9`](https://testnet.bscscan.com/tx/0x2bbd3520264d5056a2b371e249da1c4519c70eb015fca54ad90a3adaa6293ba9) |

What the token's event says about the first one:

```text
ConfidentialTransfer
  from    0x9C350163af1193584442dD72ca0243777707ad0c     public
  to      0x3F0BF6ccEDF257B85076CE1c1a77FFb96A12aa6b     public
  amount  0x71c8b192af4f3a20ae8f24e8a15b8c431eec11a0…    a handle: it names an encrypted value
```

A colleague, an outsider, the employee and even the employer were made to ask Zama for figures that are not theirs. All were
refused. [TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md) lists every transaction, and
`pnpm acceptance:testnet` repeats it with new wallets.

| Contract                        | Address on BNB testnet                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| cUSDCMock, confidential, Zama's | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDCMock, the public test token | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

**CONFPAY deploys no contract of its own.** Money goes from the treasury straight to each person's wallet, through
Zama's token. There is no pool, no vault and no key of ours in between.

## Who can do what

| Role                    | Prepare | Approve | Authorise and pay | Roles and settings | See their own pay |
| ----------------------- | :-----: | :-----: | :---------------: | :----------------: | :---------------: |
| Owner                   |   Yes   |   Yes   |   If appointed    |        Yes         |      If paid      |
| Administrator           |   Yes   |   Yes   |   If appointed    |    Most of them    |      If paid      |
| Payroll manager         |   Yes   |   No    |   If appointed    |         No         |      If paid      |
| Auditor                 |   No    |   No    |        No         |     Reads them     |      If paid      |
| Employee and contractor |   No    |   No    |        No         |         No         |        Yes        |

The database enforces this, not the buttons. One person can belong to several organisations with one wallet, and none of
them learns about the others.

## How it is built

```mermaid
flowchart TB
    subgraph Browser
        UI["Next.js 16 · React 19"] --- SDK["Zama SDK<br/>encrypts and opens amounts"]
        SDK --- W["The person's wallet<br/>holds every key"]
    end
    subgraph Server["CONFPAY server"]
        API["Server actions<br/>check session and role"] --- CO["Copilot<br/>fixed tools only"]
    end
    DB[("Supabase Postgres<br/>row level security, scheduler")]
    CHAIN["BNB Smart Chain testnet<br/>cUSDCMock, ERC-7984"]
    ZAMA["Zama Protocol<br/>relayer and key holders"]
    AI["AI provider<br/>optional"]
    UI --> API --> DB
    W --> CHAIN
    SDK --> ZAMA
    API -->|checks receipts| CHAIN
    CO -.->|no names or amounts<br/>from records| AI
```

| Part       | Choice                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| App        | Next.js 16, React 19, TypeScript, Tailwind CSS 4                                                        |
| Encryption | `@zama-fhe/sdk`, ERC-7984 confidential token, decryption by EIP-712 permission                          |
| Wallets    | wagmi and viem, Sign-In with Ethereum (EIP-4361), contract wallets through ERC-1271 and ERC-6492        |
| Data       | Supabase: Postgres with row level security on every public table, and the scheduler inside the database |
| AI         | Open model on Groq (free), or Claude. Optional                                                          |
| Email      | An organisation's own Gmail, send-only. Optional                                                        |
| Tests      | About 800 application tests, 10 contract tests with Foundry, real payments on testnet                   |

## Honest status

CONFPAY was built for the Zama track of the BNB Chain Privacy Hackathon.

- **Testnet only.** Test tokens have no value. Do not pay real salaries with it.
- **Not independently audited.** We reviewed it ourselves and publish what we found, including what is
  still open: [SECURITY_AUDIT.md](./SECURITY_AUDIT.md) and [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md).
- **It depends on Zama's test network.** If that is down, nobody can pay or open an amount until it is back.
- **Connecting Gmail** works for listed test users only until Google has reviewed the app. Everything else works
  without it.

---

## Run it locally

You need Node.js 22.18 or later and pnpm 10. Foundry is installed as a package.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000. Every variable may stay empty; the public pages then work and sign-in does not.

<details>
<summary><b>Turn on sign-in, payroll and payments</b></summary>

1. Create a free project at [supabase.com](https://supabase.com).
2. In its SQL editor, run the files in `supabase/migrations` in name order.
3. Put the project URL, publishable key and secret key in `.env.local` and restart.
4. In Supabase, under Authentication > Sign In / Providers, keep Email on and turn off "Allow new users
   to sign up". Only our server creates accounts.
5. To keep agreed pay and documents, set `DATA_ENCRYPTION_KEY` to at least 32 random characters, for
   example from `openssl rand -base64 32`. Keep a copy: without it they cannot be read again.
6. Open `/sign-in` at the exact address in `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000` by default).

[docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md) covers the details.

</details>

<details>
<summary><b>Optional: AI, email, phone wallets</b></summary>

- **AI.** Set one key: `GROQ_API_KEY` from [console.groq.com](https://console.groq.com/keys), free for some 20 to 30
  questions a day, or `ANTHROPIC_API_KEY` from [platform.claude.com](https://platform.claude.com), which costs
  money per question; set a spending limit there. An owner then turns AI on in the copilot.
- **Email.** An organisation can connect a Gmail account to send invitations and notices from. It needs a Google
  client, set as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. [docs/GMAIL.md](./docs/GMAIL.md) has the steps.
- **WalletConnect.** Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` to let people scan a code with a phone wallet.

</details>

<details>
<summary><b>Deploy to Vercel</b></summary>

1. Import the repository at [vercel.com/new](https://vercel.com/new) and keep the settings it detects.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and
   `DATA_ENCRYPTION_KEY`, then deploy. Paste the last two there and nowhere else.
3. Set `NEXT_PUBLIC_SITE_URL` only to use an address other than the project's production domain. Wallets
   sign in to that one address, so sign-in does not work on preview deployments.

Changed variables take effect with the next deployment. When an update brings a new file in
`supabase/migrations`, run it in the SQL editor; the site says so until you have.

</details>

| Command                    | What it does                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                 | Development server                                                  |
| `pnpm check`               | Format, lint, types, tests and production build, as CI runs them    |
| `pnpm test`                | Unit, component and database tests (no Docker or network needed)    |
| `pnpm contracts:test`      | Contract tests on a local FHE stack                                 |
| `pnpm contracts:test:fork` | Contract tests against live BNB testnet state                       |
| `pnpm check:zama`          | Checks the live RPC, Zama contracts, relayer and payroll test token |
| `pnpm acceptance:testnet`  | Makes real testnet payments with throwaway wallets; needs test BNB  |

## Read more

| About                | Documents                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payments and privacy | [Payment architecture](./PAYMENT_ARCHITECTURE.md) · [Confidentiality](./docs/CONFIDENTIALITY.md) · [Privacy verification](./PRIVACY_VERIFICATION.md) · [Testnet evidence](./docs/TESTNET_EVIDENCE.md)                                 |
| Product              | [Payroll](./docs/PAYROLL.md) · [Employee portal](./EMPLOYEE_PORTAL.md) · [AI copilot](./AI_ARCHITECTURE.md) · [Gmail](./docs/GMAIL.md) · [Design](./docs/DESIGN.md)                                                                   |
| Engineering          | [Architecture](./ARCHITECTURE.md) · [Sign-in and wallets](./docs/AUTHENTICATION.md) · [Data classification](./docs/DATA_CLASSIFICATION.md) · [Integrations](./docs/INTEGRATIONS.md) · [Third-party notices](./THIRD_PARTY_NOTICES.md) |
| Security and quality | [Security rules](./SECURITY.md) · [Internal security audit](./SECURITY_AUDIT.md) · [QA](./QA_REPORT.md) · [Performance](./PERFORMANCE_REPORT.md) · [Known limitations](./KNOWN_LIMITATIONS.md)                                        |
| Status               | [After the audit](./UPDATED_IMPLEMENTATION_STATUS.md) · [Everything built](./IMPLEMENTATION_STATUS.md) · [Deployment readiness](./DEPLOYMENT_READINESS.md)                                                                            |
