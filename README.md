# CONFPAY

**Confidential Payroll. Intelligent Payouts.**

CONFPAY lets an organisation pay employees and contractors on BNB Chain without publishing what
anyone earns. Amounts are encrypted on-chain with the [Zama Protocol](https://docs.zama.org/protocol);
only the payer and the recipient can decrypt them.

Built for the Zama track of the BNB Privacy Hackathon. It targets **BNB Smart Chain testnet (chain
ID 97)**, has not been audited, and must not be used to pay real salaries.

Accounts, organisations, invitations and both workspaces work. Payroll itself is not built yet:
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

1. Create a free project at [supabase.com](https://supabase.com).
2. In its SQL editor, run the files in `supabase/migrations` in name order.
3. Put the project URL and publishable key in `.env.local` and restart.
4. Under Authentication > URL Configuration, set the site URL to `http://localhost:3000` and add
   `http://localhost:3000/auth/callback` to the redirect URLs. Do the same for your deployed address.
5. Under Authentication > Email Templates, replace "Confirm signup" and "Reset password" with the
   files in `supabase/templates`. Supabase's own templates work too, but only in the browser that
   asked for the email.
6. Keep "Confirm email" switched on. CONFPAY relies on it to know that an address is someone's own.
7. Open `/register` to create an account and an organisation.

Supabase's built-in mailer is for trying things out: it is limited to a few messages an hour and to
your own team's addresses. Set your own SMTP server before inviting anyone else.

**Google sign-in (optional).** Add your Google OAuth client under Authentication > Sign In / Providers
in Supabase. The button appears within five minutes of switching it on.

**Invitations** are links that you copy or send from your own mail program. CONFPAY does not email them.

## Deploy to Vercel

1. Import the repository at [vercel.com/new](https://vercel.com/new) and keep the settings it detects.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then deploy. Set
   `NEXT_PUBLIC_SITE_URL` only to use an address other than the project's production domain.
3. In Supabase, under Authentication > URL Configuration, set the site URL to the deployed address and
   add it with `/auth/callback` to the redirect URLs.

Changed variables take effect with the next deployment.

## Commands

| Command                    | What it does                                                        |
| -------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                 | Development server                                                  |
| `pnpm check`               | Format, lint, types, tests and production build, as CI runs them    |
| `pnpm test`                | Unit, component and database tests (no Docker or network needed)    |
| `pnpm contracts:test`      | Contract tests on a local FHE stack                                 |
| `pnpm contracts:test:fork` | Contract tests against live BNB testnet state                       |
| `pnpm check:zama`          | Checks the live RPC, Zama contracts, relayer and payroll test token |

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md): structure, boundaries, privacy model and decisions
- [IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md): what is built, verified and blocked
- [docs/INTEGRATIONS.md](./docs/INTEGRATIONS.md): dependency and integration checklist
