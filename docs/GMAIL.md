# Email through Gmail

An organisation can let CONFPAY send its invitations and notices from a Gmail account of its own. It is
an extra. Signing in, inviting, approving, paying and being paid work the same without it, and the bell in
CONFPAY stays the record of what someone was told.

It is not a way to sign in. The Google client here is separate from Supabase, accounts know nothing of it,
and the page Google sends people back to does nothing for someone who is not signed in with their wallet.

## What CONFPAY asks Google for

| Permission     | Why                                       |
| -------------- | ----------------------------------------- |
| `gmail.send`   | To send. It cannot read, change or delete |
| `openid email` | To show which account is connected        |

Nothing else: no inbox, contacts, files or calendar.

Google shows the first one as a box that starts out empty. Someone who goes on without ticking it comes back
with "Google did not get your permission to send", and nothing is connected. A typed address and a code cannot
replace this page: they show whose mailbox it is, but only Google can let an app send from it.

People can also confirm **their own** address with Google. That asks for `openid email` alone. Google makes an
exception for it: no test user list, no warning and no end after 7 days, even before its review
([source](https://support.google.com/cloud/answer/15549945)).

## Setting it up

You need a Google account, about 15 minutes, and access to the settings of your host.

1. Run `supabase/migrations/20270104000000_mail.sql` in the Supabase SQL editor. Until then the pages work
   as before and say that email needs an update.
2. Open [console.cloud.google.com](https://console.cloud.google.com), create a project and enable the
   **Gmail API** in it (APIs & Services > Library).
3. Under **Google Auth Platform**, press Get started. Enter the app name, your support address, and choose
   **External** as the audience.
4. Under **Data access**, add the scopes `openid`, `.../auth/userinfo.email` and
   `https://www.googleapis.com/auth/gmail.send`.
5. Under **Audience**, add the Gmail address you want to connect as a **test user**.
6. Under **Clients**, create a client of type **Web application**. Add one authorised redirect URI, exactly:
   `https://YOUR-SITE/api/google/callback`. For this project that is
   `https://confpay.vercel.app/api/google/callback`. For local work, add `http://localhost:3000/api/google/callback`.
7. Put the client ID and the client secret into your host as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`,
   and deploy again. `DATA_ENCRYPTION_KEY` and `SUPABASE_SECRET_KEY` have to be set too.
8. In CONFPAY: Settings > Communication > Connect Gmail, or the team step of the onboarding. Tick the box on
   Google's page. Then send a test.

If one of the two values is missing or mistyped, email stays off, the settings page says so, and the rest of
the site is not affected.

## What Google still has to approve

This is **not done yet** for confpay.vercel.app. Until it is:

| State of the Google project      | Who can connect                 | What they notice                                                        |
| -------------------------------- | ------------------------------- | ----------------------------------------------------------------------- |
| Testing (where a project starts) | Up to 100 addresses you listed  | A warning first. **The connection ends after 7 days** and is made again |
| In production, not verified      | Anyone, up to 100 people in all | A warning that Google has not verified the app                          |
| In production, verified          | Anyone                          | Google's normal page                                                    |

`gmail.send` is one of Google's _sensitive_ scopes, so verification means a review. Google asks for:

- a home page and a [privacy policy](https://confpay.vercel.app/privacy) on the same domain, which says how
  data from Google is used and that the Limited Use rules are kept;
- proof in Google Search Console that you own that domain. For a `vercel.app` address this can fail. A domain
  of your own is the sure way;
- why the scope is needed, and a short video of connecting and sending;
- up to ten days or so of patience.

It does not need the yearly security assessment, which is for scopes that read mail. A company on Google
Workspace may also have to allow the app in its own admin console.

CONFPAY does not work around any of this. For the hackathon demo, Testing with a listed account is enough.

Sources: [scopes](https://developers.google.com/workspace/gmail/api/auth/scopes),
[OAuth for web servers](https://developers.google.com/identity/protocols/oauth2/web-server),
[sending](https://developers.google.com/workspace/gmail/api/guides/sending),
[verification](https://support.google.com/cloud/answer/13463073),
[audience](https://support.google.com/cloud/answer/15549945),
[user data policy](https://developers.google.com/terms/api-services-user-data-policy).

## How it works

**Connecting.** An owner or administrator reads what is asked for and agrees. `begin_mail_connection` stores a
hash of a random state with a sealed PKCE verifier and nonce, for ten minutes. Google's answer
(`/api/google/callback`) counts only if the state is in this browser's cookie, belongs to this session and has
not been used. The ID token's signature, audience and nonce are checked, and that sending was really allowed.

**Keys.** The refresh and access tokens are encrypted with a key derived from `DATA_ENCRYPTION_KEY`, bound to
the organisation, in a schema the API does not expose. They are opened on the server, right before a call to
Google. No page, log or error message gets them.

**The queue.** `mail_messages` holds one row per email and person, with a key that makes it unique, so the same
event cannot be queued twice. Rows are made by the same database functions that make the notices, and cannot
hold up a payment if they fail. The server works through them right after an action. The database also asks it
to every minute while something waits, with a ticket that works once.

Right before each email, `start_mail` checks again that it is still true and still wanted: the payment is
still paid or failed, the approval still open, the invitation still valid, the category switched on, the
address the same. If not, it is dropped.

| What Google answers         | What happens                                                            |
| --------------------------- | ----------------------------------------------------------------------- |
| Accepted                    | Sent. That is what "Sent" means: whether it arrived is not known        |
| Server trouble              | Again after 1, 5, 20, 60 and 180 minutes, then failed                   |
| Too many                    | The whole mailbox rests for as long as Google says                      |
| No answer                   | Marked unclear and never sent again, because it may have gone out       |
| Access ended or not allowed | Sending stops for that organisation at once; owners are told in CONFPAY |
| The message is refused      | Failed. An owner can try again within 20 hours                          |

Mailboxes nobody used are checked twice a day. Limits: 3 emails per invitation, 200 invitations and 400
emails a day per organisation, 5 tests an hour. Rows are deleted after 90 days.

**What is in an email.** One recipient, never CC or BCC. No amounts, no payslips attached, nobody else's name or
pay. "You were paid" goes out only after our server found the payment on the blockchain. No email can approve,
sign or accept: links open CONFPAY, which asks for the wallet. An invitation still belongs to the wallet it
names, whoever reads it. What people typed is escaped, line breaks in names and subjects are removed, and
links lead only to this site.

**Spam.** Emails follow [Google's rules for senders](https://support.google.com/a/answer/81126): nothing in them is
hidden, and links show where they lead. Where an email lands is still up to the recipient's mail program. A new
sender is trusted less, and so is a shared domain such as `vercel.app`. Marking one as "Not spam" helps for that
recipient.

**Who decides.** Owners and administrators connect, disconnect and choose what goes out. They also choose whether
payroll managers may send. Each person chooses for themselves, after confirming their own address. The copilot
can write a draft; a person allowed to send reads it and presses the button.

## Where it is

| Part                              | File                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| Tables, rules, queue              | `supabase/migrations/20270104000000_mail.sql`                   |
| Google sign-in for sending, Gmail | `src/server/google/`                                            |
| Connection, templates, sending    | `src/server/mail/`                                              |
| Confirming one's own address      | `src/server/mail/own-address.ts`, `src/features/contact-email/` |
| Settings, log, invitation button  | `src/features/mail/`                                            |
| Tests with a stand-in for Google  | `tests/mail/`, `tests/database/mail.test.ts`                    |

To undo the database part, run `supabase/rollback/20270104000000_mail.sql`. Disconnect the mailboxes first:
the keys are deleted with the tables, and Google would go on listing CONFPAY.
