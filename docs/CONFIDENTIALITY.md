# Confidentiality

What CONFPAY keeps private, from whom, and where that stops. It hides **how much**. It does not hide
who paid whom, when, or that a payment happened at all.

## 1. What is encrypted

| Value                        | How                                                                     |
| ---------------------------- | ----------------------------------------------------------------------- |
| The amount of a payment      | Encrypted in the payer's browser, before the wallet is asked            |
| Every balance in `cUSDCMock` | Kept encrypted by the token; added to and subtracted from as it is      |
| The amount that really moved | Computed by the token on encrypted values, zero if the balance is short |

This is fully homomorphic encryption by the [Zama Protocol](https://docs.zama.org/protocol). The key
that could decrypt everything is split among Zama's key holders; CONFPAY never has any part of it.

## 2. What is public

The addresses of payer and recipient, the time, the token, the fee, that it was a confidential
transfer, and the amount of every shield and unshield. Test BNB and test USDC balances are public too.
The interface says so next to each payment and each balance.

**What the servers in between see.** Paying and opening amounts makes the browser contact BNB Chain's public
RPC, Zama's relayer, the Amazon S3 bucket with Zama's public keys, and a public Sepolia RPC that confirms
those keys. They learn the visitor's internet address, and the first two which wallets and handles are
asked about and when: who opens which payment, but not what it says. `next.config.ts` allows the page no
other destination (Content Security Policy).

## 3. Who can decrypt what

The token itself grants these rights inside the transfer. CONFPAY adds none and cannot.

| Value                | Employer (treasury) | The person paid | A colleague | Anyone else |
| -------------------- | ------------------- | --------------- | ----------- | ----------- |
| Treasury balance     | Yes                 | No              | No          | No          |
| Amount of a payment  | Yes                 | Yes             | No          | No          |
| The person's balance | No                  | Yes             | No          | No          |

"Employer" means whoever holds the treasury wallet. An owner, administrator or auditor without that
wallet cannot decrypt anything on chain. They do see the figures typed into CONFPAY; see section 8.

## 4. How a person opens their pay

1. Their browser makes a key pair and their wallet signs a permission for it: this token only, one day,
   free of charge. The wallet shows the request.
2. Zama's network checks that signature and checks on chain that the wallet was granted the value.
3. The amount comes back encrypted to the browser's key and is opened there.

Our server takes no part. It is never sent the key, the signature or the amount. All three live in the
tab's memory (`src/blockchain/credential-store.ts`) and go when the tab closes, reloads or signs out.

## 5. How an employer is authorised

Decrypting works as above, with the treasury wallet. **Paying** is separate and needs an approved
request, a signature by a person an owner has appointed, and the treasury wallet's own confirmation.
See [PAYMENT_ARCHITECTURE.md](../PAYMENT_ARCHITECTURE.md) and [AUTHENTICATION.md](./AUTHENTICATION.md#authorising-a-payment).

## 6. Handles and access control

What is stored and published is a _handle_: 32 bytes that name an encrypted value. Knowing it reveals
nothing. Zama's access control contract (ACL) records which addresses may use each handle. In Zama's
`ConfidentialWrapper`, a transfer grants:

- the payer their new balance,
- the recipient their new balance,
- both of them the amount that moved.

Rights on a handle cannot be withdrawn: a recipient can always open that payment again. Each transfer
makes new handles, so an old right never opens a new balance. CONFPAY never delegates decryption and
never makes a payment publicly decryptable. Unshielding does make its own amount public.

## 7. Shielding and unshielding

- **Shielding** moves public test USDC into the confidential token. The deposit and its amount are
  public. We allow the token exactly that amount, never an open-ended allowance.
- **Unshielding** takes two transactions, with a public decryption in between, and publishes the amount.
  Anyone may send the second one; the money goes to the same wallet either way. If the tab closes in
  between, the unshield can be finished later from the same browser.

Both screens say what becomes public before anything is signed.

## 8. What remains

- **The figures you type are in our database.** Preparing and approving a payment needs them. Row level
  security closes them to the people paid, to other organisations and to visitors. The payroll team,
  auditors and whoever operates the database can read them. People who are paid are never sent the
  figure: their list leaves it out, and they decrypt what arrived.
- **Agreed pay and documents are encrypted by our server, not by Zama.** They are safe from a leaked
  database, not from whoever runs the server: [DATA_CLASSIFICATION.md](./DATA_CLASSIFICATION.md).
- **Amounts can be inferred.** Shielding exactly one month's payroll, or unshielding a whole salary on
  payday, gives it away. So does paying one person and unshielding the rest. Shield early and in round
  amounts.
- **Relationships are visible.** A wallet that pays the same wallets every month looks like an employer.
- **The token has an owner**, Zama's testnet DAO (`0xE3c1b892FfC56d7653c7F9c76Bc2D91AEe768d17`). It can
  replace the token's code, pause it, block an address, or appoint observers who may decrypt every
  balance and payment. There are none now. `pnpm check:zama` fails if that changes.
- **Not audited, and test money only.** `cUSDCMock` is worth nothing.

## Threat model

| Someone who                          | Can                                                      | Cannot                                                                                           |
| ------------------------------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Watches the blockchain               | See section 2, and guess from it                         | Read amounts or balances                                                                         |
| Is a colleague                       | See their own pay                                        | Read or list anyone else's, on chain or through us                                               |
| Is an auditor                        | Read requests, recorded amounts and the log              | Prepare, approve, sign, decrypt on chain, or open agreed pay unless an owner allows it           |
| Prepares payments                    | Ask for one                                              | Approve it, or change it after approval                                                          |
| Steals a signed-in session           | See, prepare and approve what that person may in CONFPAY | Authorise or send without the wallet                                                             |
| Holds our secret key or the database | Read recorded amounts, change or delete records          | Decrypt on chain, read agreed pay or documents, sign, or move money                              |
| Changes a stored amount or address   | Stop that payment: it no longer matches its hash         | Have it signed for or sent, unless they can rewrite the hash too, as the database operator could |
| Controls the code we serve           | Show false figures and ask a wallet to sign them         | Get past what the wallet itself displays                                                         |
| Holds the treasury wallet's key      | Move all its funds without us                            | Be stopped by CONFPAY                                                                            |
| Owns the token (Zama)                | See section 8                                            | -                                                                                                |
| Runs Zama's relayer                  | Refuse service, see who asks to decrypt and when         | Read the amounts                                                                                 |
| Holds enough of Zama's key shares    | Decrypt everything                                       | -                                                                                                |
| Is, or tricks, the AI copilot        | Suggest a bad draft                                      | Approve, sign or supply an address                                                               |

A wallet shows a confidential transfer as a contract call with encrypted data, so the person confirming
cannot see the amount in the wallet itself. What they rely on is the figure on our page and the check
afterwards. A browser extension able to read pages can read an opened amount.

## How this was tested

Six kinds of unauthorised decryption were tried against the live network and refused, and an encrypted
input made for one sender was refused from another. Results are in
[TESTNET_EVIDENCE.md](./TESTNET_EVIDENCE.md). `contracts/test/ConfidentialPayments.t.sol` checks the
same rules locally with simulated encryption, which shows the logic and not the cryptography.
