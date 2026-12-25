# CONFPAY

**Confidential Payroll. Intelligent Payouts.**

CONFPAY lets an organisation pay employees and contractors on BNB Chain without publishing what
anyone earns. Amounts are encrypted on-chain with the [Zama Protocol](https://docs.zama.org/protocol);
only the payer and the recipient can decrypt them.

Built for the Zama track of the BNB Privacy Hackathon. It targets **BNB Smart Chain testnet (chain
ID 97)**, has not been audited, and must not be used to pay real salaries.

The foundation is in place and the product modules are not built yet:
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
4. Under Authentication > URL Configuration, add `http://localhost:3000/auth/confirm` to the redirect
   URLs, and the same path on your deployed address.
5. Open `/register` to create an account and an organisation.

### Add the logo

Put the official files at `public/brand/confpay-light.webp` (black, for light backgrounds) and
`public/brand/confpay-dark.webp` (white, for dark backgrounds), then restart.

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
