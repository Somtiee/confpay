# CONFPAY

**Confidential Payroll. Intelligent Payouts.**

CONFPAY lets an organisation pay employees and contractors on BNB Chain without publishing what
anyone earns. Amounts are encrypted on-chain with the [Zama Protocol](https://docs.zama.org/protocol);
only the payer and the recipient can decrypt them.

Built for the Zama track of the BNB Privacy Hackathon. It targets **BNB Smart Chain testnet (chain
ID 97)**, has not been audited, and must not be used to pay real salaries.

You can sign in with a wallet, keep a workforce with documents and agreed pay, let schedules prepare pay runs,
have a copilot check and draft them, and pay each person with a real confidential transfer:
[docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md) lists the transactions.
[IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) says exactly what works.

## Run it locally

You need Node.js 22.18 or later and pnpm 10. Foundry is installed as a package, so there is nothing
else to set up.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000. Every variable may stay empty; sign-in is then unavailable.

### Turn on sign-in

People sign in with a wallet such as MetaMask. There are no passwords.

1. Create a free project at [supabase.com](https://supabase.com).
2. In its SQL editor, run the files in `supabase/migrations` in name order.
3. Put the project URL, publishable key and secret key in `.env.local` and restart.
4. In Supabase, under Authentication > Sign In / Providers, keep Email on and turn off "Allow new users
   to sign up". Only our server creates accounts.
5. To keep agreed pay and documents, set `DATA_ENCRYPTION_KEY` to at least 32 random characters, for
   example from `openssl rand -base64 32`. Keep a copy: without it they cannot be read again.
6. Open `/sign-in` at the exact address in `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000` by default).

[docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md) covers the optional email address, moving from the
earlier email accounts, and undoing that.

**WalletConnect (optional).** Set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` to let people scan a code with a
phone wallet.

**AI (optional).** The copilot's checks work without it. To ask in your own words, set one
key: `GROQ_API_KEY` from [console.groq.com](https://console.groq.com/keys), free for some 20 to 30 questions a
day, or `ANTHROPIC_API_KEY` from [platform.claude.com](https://platform.claude.com), which costs money per
question; set a spending limit there. An owner then turns AI on in the copilot. [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md) says what is
sent.

**Email (optional).** An organisation can connect a Gmail account to send invitations and notices from.
It needs a Google client, set as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and Google's review before
everyone can connect. [docs/GMAIL.md](./docs/GMAIL.md) has the steps.

**Invitations** name a wallet address. Send the link yourself, or let CONFPAY email it once Gmail is connected.

## Deploy to Vercel

1. Import the repository at [vercel.com/new](https://vercel.com/new) and keep the settings it detects.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` `SUPABASE_SECRET_KEY` and
   `DATA_ENCRYPTION_KEY`, then deploy. Paste the last two there and nowhere else.
3. Set `NEXT_PUBLIC_SITE_URL` only to use an address other than the project's production domain. Wallets
   sign in to that one address, so sign-in does not work on preview deployments.

Changed variables take effect with the next deployment. When an update brings a new file in
`supabase/migrations`, run it in the SQL editor; the site says so until you have.

## Commands

| Command                    | What it does                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                 | Development server                                                  |
| `pnpm check`               | Format, lint, types, tests and production build, as CI runs them    |
| `pnpm test`                | Unit, component and database tests (no Docker or network needed)    |
| `pnpm contracts:test`      | Contract tests on a local FHE stack                                 |
| `pnpm contracts:test:fork` | Contract tests against live BNB testnet state                       |
| `pnpm check:zama`          | Checks the live RPC, Zama contracts, relayer and payroll test token |
| `pnpm acceptance:testnet`  | Makes real testnet payments with throwaway wallets; needs test BNB  |

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md): structure, boundaries, privacy model and decisions
- [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md): what is built, verified and blocked
- [EMPLOYEE_PORTAL.md](./EMPLOYEE_PORTAL.md): what people who are paid can do and see, and where amounts come from
- [UPDATED_IMPLEMENTATION_STATUS.md](./UPDATED_IMPLEMENTATION_STATUS.md): the state after the audit, with links to
  its reports: [security](./SECURITY_AUDIT.md), [privacy](./PRIVACY_VERIFICATION.md), [QA](./QA_REPORT.md),
  [performance](./PERFORMANCE_REPORT.md), [deployment](./DEPLOYMENT_READINESS.md) and
  [known limitations](./KNOWN_LIMITATIONS.md)
- [SECURITY.md](./SECURITY.md): the rules everything follows, and known limits
- [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md): how the copilot works and what a model sees
- [docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md): sign-in, wallets, invitations, payment authorisation
- [PAYMENT_ARCHITECTURE.md](./PAYMENT_ARCHITECTURE.md): how a confidential payment works, and how to build on it
- [docs/CONFIDENTIALITY.md](./docs/CONFIDENTIALITY.md): what is private, who can decrypt what, threats, limits
- [docs/DATA_CLASSIFICATION.md](./docs/DATA_CLASSIFICATION.md): every kind of data, its protection and who reads it
- [docs/GMAIL.md](./docs/GMAIL.md): sending email from an organisation's Gmail account, and what Google has to approve
- [docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md): real transactions on BNB testnet
- [docs/INTEGRATIONS.md](./docs/INTEGRATIONS.md): dependency and integration checklist
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md): required notices
