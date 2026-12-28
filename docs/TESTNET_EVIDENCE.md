# Evidence from BNB Smart Chain testnet

Made on 26 December 2026 with throwaway wallets, on chain 97, with Zama's `cUSDCMock`
(`0xbD875FBC6048461f703691793049Da082CeF9e78`). Every transaction succeeded except one, explained below. Look one up at
`https://testnet.bscscan.com/tx/<hash>`. The amounts of the payments are written here because it is a
test; the explorer cannot show them.

| Wallet              | Address                                      |
| ------------------- | -------------------------------------------- |
| Employer (treasury) | `0x4e4714E22a38C002e52Da85215Cb3512fc8E915f` |
| Employee            | `0x55E8C6Be5731E430AB198BC76186fE5DE3D9E1C6` |
| Colleague           | `0xe00EafC1008eA03a1f6CE079E23E9cEE243616B3` |
| Outsider            | `0x9F96BB02DdbaCC2D83bb6E8856E74fF9C106D02A` |

## `pnpm acceptance:testnet`

| What                            | Block     | Transaction                                                          |
| ------------------------------- | --------- | -------------------------------------------------------------------- |
| Create test USDC                | 150738895 | `0x9ad9f6e7395d3f3ac4bc8bf372f943515aa453201da96cf17a23c3dcec936d58` |
| Shield 600.00                   | 150738916 | `0x880bb5dd5ecfe4c4d8d9863ed7a9d81a7ace4e1c7efc87d9ac4235ee94daad33` |
| **Confidential payment 250.75** | 150738965 | `0xb7359d9aad03d2aa0d7b8638b8bc9b2ada35730d4906259614d0c3e991d79ca9` |
| Unshield 50.00, second step     | 150739070 | `0x81242fa72d6ec4fa4ea5c2900cf7eb9a5f8aba14e87329fb22ae2137cd55ce9f` |

In the same run:

- The employer decrypted what they sent, 250.75, and their lower balance. The employee decrypted what
  they received, 250.75, and their higher balance.
- **Refused** (`NotEntitledError`): the employee reading the employer's balance; the employer reading the
  employee's; the colleague reading the employee's balance and the payment; the outsider reading the
  payment and the employer's balance.
- The access control contract, asked about that amount: employer yes, employee yes, colleague no,
  outsider no.
- Refused: paying more than the balance; the employer's encrypted input sent by someone else; the same
  input with an altered proof.
- 250.75 is `0xef22430` in the token's units. It appears nowhere in the transaction or its events. In its
  place is the handle `0xaf0b92bd6cb4d811b3a1b61280561bffc193e93f64ff00000000000000610500`.
- Sender, recipient, block and time were readable by anyone, as was the unshielded amount.

## Through the app's own screens

A build of the app on a local copy of the stack, a real browser, and a scripted wallet that signs and
sends for real.

| What                                                          | Block     | Transaction                                                          |
| ------------------------------------------------------------- | --------- | -------------------------------------------------------------------- |
| **Payment 12.345678**, prepared, approved, authorised, sent   | 150740947 | `0x74e24435693da21131099ce3b259f6160fdcdbe95ffa90221b1e5c727d4c9ca9` |
| **Payment 1.50**, page lost its wallet midway, then recovered | 150741831 | `0x11f96bfd5c2bf1847490a70770aa86e07ca3a2a915db58203d4a2b3c374c2da3` |
| **Payment 12.345678** again, on the build that was published  | 150743689 | `0xfaff929ec1adc463beb4027a1ed19cabceffee56174be0f4eac9c63ae117b827` |
| Unshield 4.00, first step                                     | 150741649 | `0x9e6172a9afcee9b65917cfe6d8d968159d3166c457950db0dd3c90b381e812c1` |
| Unshield 4.00, second step                                    | 150741680 | `0x03bb06228f3786af7feb797e049934213dc411fcd88dcd89c8dd7ea2d605891d` |

Also seen in those runs: a second browser could not send the same payment; declining in the wallet freed
it to be sent again; a hash of another payment was refused; more than the balance was stopped before the
wallet was asked; the employee opened their amount and it was sealed again when the wallet changed;
nothing decrypted was left in browser storage.

## On the hosted site

The same at https://confpay.vercel.app, with its own database, new accounts and the scripted wallet: an
organisation was created, a treasury registered, and an employee and a colleague invited.

| What                                             | Block     | Transaction                                                          |
| ------------------------------------------------ | --------- | -------------------------------------------------------------------- |
| Shield 25.00                                     | 150754143 | `0x3345f5e11f1170bf4e94718c5d5d27d5cf2a8783627f0de3caf20d0ea73bd291` |
| **Payment of 17.65**                             | 150754866 | `0x4d02b907cbfb9c9daf939a53c2af2c72caf55edfa2a633d3ff4d81a23144598a` |
| Unshield 5.00, first step                        | 150755060 | `0x5f6943cfd0a0875cd1d9753c6e68ce10ade3b78e540d511f4ad6cc8c88184f31` |
| Unshield 5.00, second step, sent by someone else | 150755095 | `0x00195e9a6b7af483599962bd5e523b37e314516798455e01d0c7f3d6235366df` |

Another wallet completed that unshield just before ours, in the same block. Ours,
`0x70d08053e881f93a13ded778654536000fd5060b65d49ad3d576d9ecc0f6de6a`, therefore reverted. The 5.00 reached
the treasury once, its public balance going from 2,382 to 2,387, and the app reported it as unshielded.

The employee opened 17.65 with their wallet. The site never sent them the figure. The colleague saw no
payment, was kept off its page, and got nothing from the database's API.

## Pay runs

On 27 December 2026, on a local copy of the stack (all but the last row) with real encryption and a scripted wallet. The first run
was prepared by the database's own scheduler with no browser open, then reviewed, partly filled from a CSV
file, approved and signed. The second was started by hand on a computer and finished on a phone-sized screen.

| What                                             | Block     | Transaction                                                          |
| ------------------------------------------------ | --------- | -------------------------------------------------------------------- |
| **Weekly run**, 2.10, 1 of 3                     | 150889529 | `0xe61a07f15f9b03776706c1c92a315153dc05d17195e82d2bc8a94ef822fd3c15` |
| **Weekly run**, 1.50, 2 of 3                     | 150889587 | `0xb03d75e7b096bc88b4747b21293a6479392580cfba8ed6a9cd74abb0098cb3f6` |
| **Weekly run**, 2.75, 3 of 3                     | 150889651 | `0xb48e14121fcd2e7b5dc2c2e5246a1d70ae55cf6ca96d54891f4b7ce1528e07d9` |
| **Bonus run**, 0.50, then stopped on purpose     | 150889876 | `0x8af826693f978182146a172c1eadde4d888d9d4cea6b3f6425df16d84b681163` |
| **Bonus run**, 0.25, declined once and then paid | 150890221 | `0xcd85c295b5ca08887c9684e99ea05eff3ef0f5d718625dbf390ad6b4fd0f39c0` |
| **Hosted site**, scheduled run, 1.35, 1 of 1     | 150894167 | `0x337d8aa3eb596cceec372fd9df34e3ad612b7706e830065b3c949e92791cc87e` |

The browser was closed while the third payment was being checked. Reopening the run finished the check
without another transaction. Two of the people paid found only their own paydays, and nothing of the
runs through the database's API.

The last row was made on confpay.vercel.app in a test organisation. Its schedule was saved, the browser
closed, and the hosted scheduler prepared the run within a minute. The employee opened the amount with
their own wallet; the site never sent it.

## The Payment Command Centre

On 27 December 2026, on a local copy of the stack, with real encryption, real transactions and a scripted
wallet. The people and amounts are made up.

| What                                                          | Block     | Transaction                                                          |
| ------------------------------------------------------------- | --------- | -------------------------------------------------------------------- |
| **Run 1**, 0.50, declined in the wallet first, then paid      | 150940863 | `0xebfebcc64fe5f50706120714e38a8f429e36bbb2a9dc746d973be43fe6ab62dc` |
| **Run 1**, 0.25, the wallet's answer never reached the page   | 150940923 | `0x21119b255fa4f57fb73c94c53b266e81d766fcad717064db51d133e7e864636e` |
| **Run 1**, 0.75, the button double-clicked                    | 150941232 | `0xe55866d0db5b68366933218c301942329f59157acb6bc343fb92a78f4942c129` |
| **Run 2**, 0.40, given up, then confirmed late in the wallet  | 150941953 | `0xfe9a090c0d2c18521d690edb96271bb481c9f783e971a3ec358b11a3d35cc158` |
| **Run 2**, 0.30, answer lost, found with no browser open      | 150942075 | `0x478a25d688438f6797f9df9886876c02170cfd5736612b313af0abfa4d6816bd` |
| **Run 2**, 0.20                                               | 150942474 | `0x68ea50bf8c96c2d12582988a68130d3ce8ee9a6861d10a84ac0b5976873f1905` |
| **Run 3**, 0.10, then stopped on purpose                      | 150944152 | `0xd2395ea1673b3b988bb0a883ef46e7ba9e3b2babfdf299b8a6c2f6ded9563b1d` |
| **Run 3**, 0.30, paid alone after someone else's was declined | 150944387 | `0xf48a610ce64cef3b2184bdcaf21c82c151438a1395728ec4518ca3a15a9b385e` |
| **One payment**, 1.50, answer lost, another browser refused   | 150942853 | `0x962eb10d6e42c9d7015a2504655d69892f69574bc90b648c5ac1eca21021a816` |

What was seen on the way:

- **Nobody was paid twice.** Every person in these runs has one confirmed transaction. In run 2 the next
  attempt found the late one before the wallet was asked, and sent nothing.
- **Safe recovery.** After each interruption only those not yet paid were asked for. The declined person in
  run 3 was left out with a reason, and the run finished.
- **Reconciliation without a browser.** A due attempt was handed out against a ticket, as the database's job
  does, found on chain by reading blocks, and settled. The same ticket was refused a second time, as were
  a made-up one and none. The local database cannot send web requests, so a script delivered the ticket.
- **Refused:** the sign-in wallet instead of the treasury; more than the balance, before the wallet was
  asked; a second browser; another payment's hash; "nothing was sent" when something was; cancelling
  while sending; paying a cancelled payment from an older tab.
- **Roles.** A payroll manager, an administrator and an auditor, none of them appointed, were offered no way
  to pay. Two people who are paid were kept off the pages, read no attempt, amount or history through the
  database's API, and had nine payment functions refused with "permission denied".
- **The employee** opened 0.50 with their own wallet. No response from the site contained the figure.

`pnpm acceptance:testnet` passed again the same day: 250.75 paid in
`0x4ef92be696df4e069872d39dd95033240ec1c80410c1f44e6ec0f2ea0e0e5876`, opened by both sides, and all six
unauthorised decryptions refused by Zama's network.

### On the hosted site

The same day, at `confpay.vercel.app` with its own database: one payment of 1.15 to a test employee.

1. Declined in the wallet. Nothing was sent.
2. The browser was closed while the amount was being encrypted. The scheduler looked, found nothing, and the
   attempt stayed open until the payer said that nothing was sent and the chain agreed.
3. Sent, with the wallet's answer withheld and the browser closed. When the page was next opened, three
   minutes later, the scheduler had already found the transaction and settled it. The treasury's wallet then
   opened the amount, and only then did the page say paid. Nothing was sent again.
4. The employee opened 1.15 with their own wallet; no response from the site contained the figure. A
   colleague was kept off the payment, and the database gave them no request, amount, attempt or history.

Transaction `0xda1bdb0e3d2ba06682793074335ecdd22d8c09336e1f4b62a77e09bb0077b65a`, block 150947454.

**Real, simulated and local.** Everything above is on the live testnet. The unit and component tests use a
simulated chain and wallet, and the contract tests simulated encryption. Replaced and dropped
transactions, invalid proofs in the page, and a decryption service that is down were tested only that way.

## The employee portal

27 December 2026, in a browser against a local copy of the stack, with the live test network and Zama's live
service. The wallet is scripted and signs for real; the people are made up.

- **A balance.** The card went through "Balance encrypted.", "Requesting authorized access.", "Decrypting." and
  "Balance available." with one signature and no transaction, and covered the figure again.
- **A payment.** The employee's wallet opened 0.50 from transaction
  `0xebfebcc64fe5f50706120714e38a8f429e36bbb2a9dc746d973be43fe6ab62dc`. No response from the site had
  contained the figure until the employee asked for the payroll record, which said the same.
- **A payslip and receipts** for that payment were opened and downloaded as PDF.
- **Refused.** A colleague asking for that payment, its receipt and its payslip got "not found" from pages,
  files and database functions, and could write to no announcement, role, schedule, run or treasury. A visitor was
  sent to sign in. That the token's access list refuses the decryptions themselves is shown under
  [`pnpm acceptance:testnet`](#pnpm-acceptancetestnet).
- **A new person** accepted an invitation that another wallet could not, reached the portal without an email
  address, changed their pay wallet, and could be paid there once the employer had approved it.

## Not shown by this

A phone or a smart-contract treasury. The project owner has since paid someone on the hosted site with a real
wallet extension; that transaction is not listed here because it is theirs.

## The audit

On 27 December 2026, between 20:38 and 21:08 UTC, with the Content Security Policy that is now in force for everything made
through the app's screens. What it showed is in [PRIVACY_VERIFICATION.md](../PRIVACY_VERIFICATION.md) and
[QA_REPORT.md](../QA_REPORT.md).

| What                                               | Block     | Transaction                                                          |
| -------------------------------------------------- | --------- | -------------------------------------------------------------------- |
| Shield 600.00                                      | 150983725 | `0x0776b7a22be8309718d7fc8b230e0844f5e2c812c44e74eb4f097edb7b70fefe` |
| **Confidential payment 250.75**, taken apart       | 150983775 | `0xcf727ddf15c0429362fe5182e4ea3fd5ee77279a7c4c34b1c5ab37eb7c62f0cb` |
| **Confidential payment 250.75**, second run        | 150983944 | `0x60bdadbffddeb20e598e6bc44c4f942904c8d2b4665890212ddcc73af6a587c8` |
| **Pay run**, 0.11, declined first                  | 150984718 | `0x3c94df4fcb7aaea0d67d6f715f5c81d0a593c2ef267a2fb3b18384ba84ae383e` |
| **Pay run**, 0.12, answer lost, found by itself    | 150984788 | `0x58ced79d77618616f9c6460e21f2109c20f69063a9a644e6646054641fab3912` |
| **Pay run**, 0.13                                  | 150985109 | `0x26ee154552eff169a433b641346ccedc0ebc2b2b4c854f6fd13e0805558f6889` |
| Unshield 3.00, first step                          | 150987464 | `0x041ec1c990ae52c05d34bd2579c2cbfd0e74cbed348f2b2796fa4e31a8399c0a` |
| Its second step, reverted: someone else was faster | 150987494 | `0x9902e3c52d22596545d85ef4ce22b453ccc070dee4835fdfb9dfd60426c5faa0` |
| Unshield 2.00, first step                          | 150987583 | `0xe40f52554bc73bc3993c211c3193b3eab5144fd4b52c73b46e90a06b8062a8a2` |
| Unshield 2.00, second step                         | 150987613 | `0x92493717e2f6f2bd7f256e8bbf3cbf16641cbf09d89c9e3d522a3853ba4d223b` |

### The payroll in the README

Prepared by its schedule, approved, authorised and paid through the screens, between 21:27 and 21:30 UTC. The company is
invented. All five became final, the treasury opened each amount and found it complete, and the first person opened their balance
of 4,250.00. The access control contract allows each amount to the payer and to the person paid, and refused it to a colleague.

| Amount from the records | Block     | Transaction                                                          |
| ----------------------: | --------- | -------------------------------------------------------------------- |
|     40,000.00, shielded | 150989524 | `0xf821503359270f08e63b7f6490ab0e2ef417f5da8da7e88edf87e4f17dc3595e` |
|                4,250.00 | 150990192 | `0x35a83eb64fee8431f3648119f784461db662372a0765efa06b0071cc62513f37` |
|                3,600.00 | 150990264 | `0x5c168d2cc14f071e804dadee829c600b2a28cdca9ee8ef70cc705adde471b70b` |
|                2,400.00 | 150990336 | `0xbc9022cdc9b3b0171ec45c028851b900983836c17169460672d9022cd2afce70` |
|                2,900.00 | 150990408 | `0xee30197ccadc13cd4658345d37a7abb61e0661f807c290c45b59d678cacbf195` |
|                1,850.00 | 150990480 | `0x2bbd3520264d5056a2b371e249da1c4519c70eb015fca54ad90a3adaa6293ba9` |

## The videos

Filmed on https://confpay.vercel.app on 28 December 2026, with real MetaMask windows and an invented company, "Baobab
Studio". Times are UTC. Every transaction was read back from a BNB testnet node and succeeded, and the treasury opened each
amount and found it complete.

| What                                       | Amount from the records | Block     | Time  | Transaction                                                          |
| ------------------------------------------ | ----------------------: | --------- | ----- | -------------------------------------------------------------------- |
| Shielding. The chain shows this amount     |               16,000.00 | 151044146 | 04:13 | `0xb48574e100348eea91504cbcff129c5b4dce995d5142b1f6e321da0ad55c0f1c` |
| Monthly payroll, Amara                     |                4,250.00 | 151045891 | 04:26 | `0xcbe9b71cd8212ae5c58b8ce7a8bebc1bf675cc65f2a06331c9e5144d17a9ecef` |
| Monthly payroll, Kenji                     |                3,600.00 | 151045969 | 04:26 | `0x190c89e1cf680171790f446e3efe9995c0856997c99ca4a422f95cdabf2ae975` |
| Monthly payroll, Lena                      |                2,400.00 | 151046044 | 04:27 | `0xdfad55916d557cc8453b78c5773211c186888faa8881442814f76280801202ec` |
| Monthly payroll, Sofia                     |                1,850.00 | 151046119 | 04:27 | `0x585a21c7cd64e737a0e8642e9333f3d922e9a7bb2fe75ab001fcbaa5839286a2` |
| Monthly payroll, Tunde                     |                2,900.00 | 151046196 | 04:28 | `0x3c8f27d5756b82092ead6fdc49279ef00b909263b8fd8e81bf4677e3a8eaa540` |
| Contractors, Kenji                         |                1,800.00 | 151048882 | 04:48 | `0x2603968912869a665f56dfba90058d0ab4c2122286458f7372fe154d58466ca8` |
| Contractors, Lena, after one was cancelled |                1,200.00 | 151049121 | 04:50 | `0x7e89b118a0e03fc68ff64b0f9a8d71cb4bc57b54efa0783942acd4bd913047d7` |
| Contractors, Sofia                         |                  925.00 | 151049193 | 04:51 | `0x169a4d5849648771e321fa8d738d9d26785eb0a198410be2ffe0c6065665b05b` |
| Drafted by the copilot, Kenji              |                1,800.00 | 151050502 | 05:00 | `0xda372fd641ca0d20f8aa4dcb6af0551011dae27e1939068ed0064193ec737edf` |
| Drafted by the copilot, Lena               |                1,800.00 | 151050584 | 05:01 | `0xa3909b87b9d192f34e7eeb26f3af7bc4ded0dcf032e61b86b9e15953df065b9b` |
| Drafted by the copilot, Sofia              |                  925.00 | 151050656 | 05:01 | `0x7870152b33f2d867cef46eb45e73fe93ca223bd83001d230569739d54d4e4a1a` |

The payments' amounts were searched for in the transactions' data and events, and are not there.
