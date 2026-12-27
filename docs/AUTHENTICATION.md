# Authentication and access

Your wallet is your account. There is no password, and no email or Google sign-in. A signature proves
who someone is; rows in Postgres decide what they may do.

## What replaced what

| Before (Prompt 03)                                        | Now                                                                                    |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Email and password, optional Google                       | A signed message (EIP-4361). The forms, reset flow and Google button are removed       |
| Supabase Auth user, created by registering                | The same kind of user, created by the server after it has checked a signature          |
| `profiles.id` as the person's identity                    | Unchanged. Wallets attach to it, so nobody's identity changes with their wallet        |
| Invitation to an email address, with a secret in the link | Invitation to a wallet address. The link is not a secret                               |
| Organisation and personal wallet, stated by their owner   | Treasury and pay wallet, both proven by a signature                                    |
| Roles, organisations, workspaces, audit log               | Kept. Two layers were added: a live wallet session, and separate payment authorisation |

## Signing in

```
Browser                            Server                              Postgres
connect a wallet
ask for a message (address) ─────> 24 random bytes, 5 minutes ───────> wallet_challenges
                            <───── EIP-4361 message + httpOnly cookie
wallet signs it
send message + signature ────────> use up the nonce ─────────────────> one attempt each
                                   check every field and the signature
                                   find or create the account
                                   open a Supabase session ──────────> wallet_sessions, 24 hours
                            <───── httpOnly session cookies
```

The server refuses a message with the wrong domain, URI, chain, nonce, address, purpose or expiry, and
then compares the whole text with the one it issued. Specifically:

- **Replay.** A nonce is used up before anything is checked, and the cookie ties it to the browser that
  asked. Someone who copies both still finds it spent.
- **Phishing.** The message names this site, so wallets warn when another site shows it, and we refuse a
  message that names another. We do not ask for signatures on a host other than the configured one.
- **Purpose.** Signing in, adding a wallet, registering a treasury and authorising a payment are
  different messages. A signature for one is worthless for the others.
- **Guessing and flooding.** 30 requests per visitor in five minutes, counted under a keyed hash of the
  IP address.

Signing is free, sends no transaction and works whatever network the wallet is on. The message always
names BNB Smart Chain testnet. CONFPAY never asks for a private key or recovery phrase.

### Which wallets work

| Wallet                                                 | State                                                                             |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Browser extensions that announce themselves (EIP-6963) | Works. Tested with a simulated wallet, not with the real MetaMask or Trust Wallet |
| MetaMask and Trust Wallet on a phone                   | A link opens CONFPAY in the wallet's own browser. Not tested on a device          |
| WalletConnect                                          | Built. Appears once a project ID is set. Not tested against the live relay        |
| Contract wallets (ERC-1271)                            | Works when deployed on BNB testnet. Tested with a contract on a local chain       |
| Contract wallets not deployed yet (ERC-6492)           | The library supports it. Not tested                                               |

With a WalletConnect project ID set, the sign-in page also contacts WalletConnect's own servers.

A contract wallet that exists only on another network cannot sign in: we ask the contract on BNB
testnet.

### Sessions

Supabase issues the tokens, but the database honours one only while `wallet_sessions` holds a live row
for it: started by a signature, not past its length (1, 8 or 24 hours, as the person chose), not ended, and its wallet still verified. So:

- Signing out, ending one device, "sign out everywhere" and removing a wallet take effect on the next request.
- A Supabase session obtained any other way, such as through an email link, reads and changes nothing.
- When the browser wallet switches account, a banner says so. The session stays with the wallet that
  signed until another one signs in.

## Wallets

| Wallet          | Table               | Proven by                                 | Gives                             |
| --------------- | ------------------- | ----------------------------------------- | --------------------------------- |
| Sign-in wallets | `wallets`           | Signature in the last request             | Access to one account, no role    |
| Pay wallet      | `personal_wallets`  | Chosen among the person's sign-in wallets | Where they are paid               |
| Treasury        | `treasury_wallets`  | Its own signature, for that organisation  | Where payroll is paid from        |
| Authorising     | `payment_executors` | An owner appoints a member                | The right to sign off on payments |

One address belongs to one account at most. An account can have several and should: **whoever loses their
only wallet loses the account**, and nobody at CONFPAY can restore it. Adding a wallet takes a signature
from it and a sign-in less than 15 minutes old. The wallet in use, and the one someone is paid to,
cannot be removed.

An organisation can require that a new pay wallet is approved by an owner or administrator before anyone
is paid to it. The person is told that it waits, and that it was approved.

An employer sees the wallet each person joined with and the one they are paid to, not their others.

## Organisations and invitations

Creating an organisation takes a wallet session and acceptance of the terms at `/terms`. One database
function creates it, makes the caller its owner and records which version of the terms they accepted.

An invitation names a wallet address and a role, and lasts 7 days. Only an account that has verified
that wallet can accept, once. Inviting the same wallet again cancels the earlier invitation. It can be
cancelled at any time, and stops working when its sender could no longer grant the role. People see
their open invitations after signing in, with or without the link.

Someone to be paid is invited together with their employment record, one by one or from a CSV file
([ARCHITECTURE.md](../ARCHITECTURE.md#workforce)). The email address an employer may note there proves
nothing and lets nobody in.

Roles and who may grant them are in [ARCHITECTURE.md](../ARCHITECTURE.md#access-control).

## Authorising a payment

Being signed in is not consent to pay. Neither is approving. A payment needs all of these:

1. A payment request, prepared on the employer side, naming a verified treasury.
2. Approval by as many owners or administrators as the policy asks. A rule says whether someone may
   approve their own. A payroll manager can prepare a payment but never approve one.
3. A signature (EIP-712) by someone an owner has appointed, with the wallet they joined with, naming
   that request, its contents, its treasury and a single-use nonce.

The database checks each step, and checks the policy and treasury again at the last one. The copilot has
no part in it: it holds no key, and nothing it returns can sign or approve. The contents are one hash
over the network, the token, the treasury and each wallet with its amount. The server works that hash
out again from the stored rows before anyone can sign, so a row changed in between stops the payment.
What happens next is in [PAYMENT_ARCHITECTURE.md](../PAYMENT_ARCHITECTURE.md).

This controls what CONFPAY will submit. The treasury is still an ordinary wallet: whoever holds its key
can move its funds without us.

## Optional email

People can add an address on their account page, at the end of either onboarding, or never. It is shown to
their employer, and they choose which notices they also want there. Notifications inside CONFPAY never depend
on it. It cannot sign anyone in, join an organisation or approve a payment. There are two ways to confirm it:

- **With Google.** Google is asked for `openid email` and nothing else, and its keys are dropped at once. The
  question is kept in an encrypted cookie for ten minutes and answered only for the same person in the same
  browser. This works for everyone, also before Google's review ([GMAIL.md](./GMAIL.md)).
- **With a code** of 8 characters, sent from the Gmail account of an organisation they belong to. It works once,
  for an hour, only in the account that asked for it. Only its hash is kept.

On a site without a Google client, Supabase sends a link instead, which signs nobody in either.

Gmail is a separate connection with its own Google client that can only send ([GMAIL.md](./GMAIL.md)). It
does not go through Supabase's Google provider, which would make it a way to sign in.

## Setting it up

In Supabase:

1. SQL editor: run the files in `supabase/migrations` in name order. For an update, run only the new ones.
2. Authentication > Sign In / Providers: keep **Email** on, because sessions are opened through it. Turn
   off **Allow new users to sign up**. Our server creates accounts, so nobody else needs to.
3. For the optional email: turn off **Secure email change** (accounts have no earlier address to ask),
   replace the "Change email address" template with `supabase/templates/email_change.html`, and set the
   site URL. To reach people outside your Supabase team you also need an SMTP server.

On the server, set the variables in `.env.example`. `SUPABASE_SECRET_KEY` is required for sign-in. It
bypasses row level security, so it belongs in the host's settings and nowhere else. The code uses it only
to record what the server has just verified; everything else runs as the signed-in person.

Supabase limits how often one server may open sessions, by default 30 in five minutes for the whole app.
Raise it under Authentication > Rate Limits before a busy demo.

## Moving from email accounts

`20261227000000_wallet_identity.sql` keeps organisations, roles, profiles, addresses and the audit log.
It cancels open invitations, which named an email address, and marks each treasury as needing a
signature. Nobody can sign in with an email address after it. Deploy it together with this version.

An address someone saved earlier is not turned into a sign-in wallet, because the old version could not
prove it was theirs. To carry an old account over, ask the person for their wallet address through a
channel you trust, then run this in the SQL editor:

```sql
select private.assign_wallet_to_account('person@example.com', '0xTheirWalletAddress');
```

The account opens when that wallet first signs in.

### Undoing it

1. Take a backup. Everything that exists only with wallets is deleted: sign-in wallets, sessions,
   payment policies, requests and approvals, and invitations to wallets.
2. Deploy the version before this one.
3. Run `supabase/rollback/20261227000000_wallet_identity.sql`.
4. Allow sign-ups again in Supabase, and restore the older email templates.

People who only ever signed in with a wallet have no way in afterwards. The test suite applies the
migration to a database with data, rolls it back and compares the two schemas.

## Known limits

- No recovery for a lost only wallet, short of an operator assigning a new one in the database.
- Someone who controls a confirmed email address could end that person's sessions through Supabase's own
  API. They cannot read or change anything.
- The terms are plain testnet terms and have not been reviewed by a lawyer.
