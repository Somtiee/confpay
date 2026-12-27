# Employee portal

The part of CONFPAY for the people who are paid: employees and contractors, under `/app/employee`. It
runs on BNB Smart Chain testnet with test tokens that have no monetary value.

Nobody needs an email address, and nothing asks for Gmail. A wallet says who someone is.

## Pages

| Page                 | What it answers                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `/overview`          | When am I paid next, did the last one arrive, what do I hold, is my wallet set, what is new      |
| `/payments`          | Every payment. Filter by employer, status, type and dates; sort; ten a page                      |
| `/payments/[id]`     | One payment: the amount from both sources, how it went, what is public, receipt to download      |
| `/receipts`          | One receipt per payment the network has recorded                                                 |
| `/upcoming`          | Coming paydays as a list, a month calendar and the steps from schedule to wallet                 |
| `/payslips`, `/[id]` | A payslip for each pay run, on the page and as a PDF; files the employer shared                  |
| `/documents`         | Contracts, statements and other files, both ways                                                 |
| `/wallet`            | Confidential balance, sign-in wallet, pay wallet, approval for each employer, history, change it |
| `/notifications`     | All or unread, in pages, mark one or all as read, announcements                                  |
| `/employment`        | What the employer has on record, without pay                                                     |
| `/settings`          | Details, optional contact email, what to be told about, where you are signed in                  |

`/history` and `/profile` lead to `/payments` and `/settings`.

## From an invitation to a payment

1. The person opens the invitation, connects the wallet it is for and signs a free message. Another wallet
   cannot accept it.
2. They join, fill in their profile and choose the wallet they are paid to.
3. The portal opens. Paydays appear as soon as a schedule includes them.
4. When a run with them in it is approved, sent and recorded, they are told each time.
5. They open the amount with their wallet. The payslip is there once the employer has checked that the
   payment arrived in full.

Someone paid by several organisations switches between them at the top. Paydays, payslips, documents,
notifications and employment are those of the open one. The payment list starts with the open one and can
show all, each under its own name and never mixed.

## Two sources for an amount

They are kept apart everywhere, in words and on the page.

| Source             | How it is read                                                                                                                                                | Said on the page        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| The blockchain     | The browser fetches the encrypted amount of that transfer. The person's wallet signs a free request and Zama opens it. CONFPAY's server never gets the figure | "On the blockchain"     |
| The payroll record | What the employer entered and approved, linked to the payment. The server reads it only when the person asks                                                  | "On the payroll record" |

With both open, the page says whether they agree. Payslips and receipts with an amount use the payroll
record, and say so.

## The balance

`features/money/balance-card.tsx`. Five states, in these words: "Balance encrypted.", "Requesting
authorized access.", "Decrypting.", "Balance available.", "Access unavailable."

- Nothing is decrypted before the person asks. The code that can is only then loaded.
- A refusal shows no figure, not even an earlier one. "Nothing yet" means that the token has never recorded a
  balance for this wallet.
- Hiding takes the figure off the page at once. So do switching wallets and leaving the tab.
- Who may open what is decided by the token's access control list on chain. An employee can open their own
  balance and the transfers to them. The treasury's balance is not theirs to open, even though it paid them.

## Paydays

| Stage             | Means                                                  |
| ----------------- | ------------------------------------------------------ |
| Scheduled         | A date on the schedule. No payment has been prepared   |
| Payroll preparing | A draft exists                                         |
| Awaiting approval | It was put up for approval                             |
| Approved          | It waits for a signature and to be sent                |
| Processing        | Being sent, or waiting for the network                 |
| Delayed           | On hold, or late                                       |
| Failed            | The network refused it; the employer can send it again |
| Completed         | Recorded and checked                                   |

The approved amount can be shown from "Approved" on, on request, as a payroll record and not as a payment.
Dates are the organisation's, in its time zone. Employees have no way to change a schedule.

## Payslips

The database writes one when the employer has checked a payroll payment. It is a snapshot: names, cycle and
amounts stay as they were, and it cannot be edited. Amounts are encrypted by our server. The PDF is made
for each download, for the signed-in person, and is not stored: there is no link that works for anybody else.

A payslip names the pay cycle, not a period worked, and has no tax or other deductions: CONFPAY knows
neither. It says that they are not on it.

Uploaded files keep using the existing encrypted storage. They come through the application after a check of
the session and the owner of the file, not through a public address.

## Changing the pay wallet

Connecting a wallet in the browser changes nothing. To change where they are paid, someone

1. adds the new wallet and proves with a signature that it is theirs;
2. chooses it, sees the old and the new address, and confirms.

The change is recorded, their employers see it, and an organisation that wants to approve new wallets has to do
so before it can pay there. Payments that were sent stay as they are. One that was prepared for the old
wallet and not sent is stopped, not redirected.

## Notifications

Payday coming up (three days ahead), payday approved, payment on its way, arrived or failed, payslip ready,
welcome, pay wallet changed or approved, documents, announcements. They never contain an amount. Topics can be
switched off, except security. They live in the app. Someone who confirmed an
address can have them by email as well, if their organisation connected Gmail, and choose which.

Owners, administrators and payroll managers post announcements from their notifications page, up to ten a day,
to everyone, employees or contractors.

## Who can reach what

The pages hide nothing that the database would give out. It gives out nothing of others:

- `my_payments`, `my_paydays`, `my_payslips`, `my_payslip`, `my_pay_record` and `my_payment_sender` take
  the person from the session. An id that is not theirs gives the same empty answer as one that does not exist.
- The `payslips` table is closed to everyone. Announcements can be read by members of that organisation.
- File routes ask for a session (401) and look the id up among the caller's own (404). Answers are not cached.

Tests: `tests/database/employee-portal.test.ts` for the rules, `features/money/balance-card.test.tsx` and
`features/payments/payment-centre.test.tsx` for the screens, `server/pdf/pdf.test.ts` for the files. What was
run on the test network is in [docs/TESTNET_EVIDENCE.md](./docs/TESTNET_EVIDENCE.md#the-employee-portal).

## Email

Optional in every way. There is a contact address that has to be confirmed, and a switch for each kind of
notice. The last step of the
onboarding offers the address, with a button to skip it. Neither can sign anyone in. The address is confirmed
with a code sent to it, or by Google, which tells CONFPAY the address and gives no access to the mailbox. An email says that something happened and links to the
portal, which asks for the wallet. It never holds an amount or a payslip. See [docs/GMAIL.md](./docs/GMAIL.md).

## Limits

- Whoever runs the server can read the payroll record, as they can for employers. Only the amount on chain is
  out of their reach.
- PDFs print Latin, Greek and Cyrillic letters. Others appear as a question mark, and the file says so.
- Moving money from a confidential balance to a public one makes that amount public. It costs a network fee.
