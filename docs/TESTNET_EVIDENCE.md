# Evidence from BNB Smart Chain testnet

Made on 26 December 2026 with throwaway wallets, on chain 97, with Zama's `cUSDCMock`
(`0xbD875FBC6048461f703691793049Da082CeF9e78`). Every transaction succeeded. Look one up at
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

## Not shown by this

A real wallet extension, a phone, a smart-contract treasury, or the hosted site making a payment.
