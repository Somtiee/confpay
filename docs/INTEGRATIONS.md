# Dependency and integration checklist

Versions are pinned exactly in `package.json`. Last verified 26 December 2026.

## Zama Protocol on BNB Smart Chain testnet

| Item               | Value                                                                                 | Source                       |
| ------------------ | ------------------------------------------------------------------------------------- | ---------------------------- |
| Chain ID           | 97 (gateway 10901)                                                                    | SDK preset, Zama docs        |
| RPC                | `https://bsc-testnet.bnbchain.org`                                                    | SDK preset                   |
| Relayer            | `https://relayer.testnet.zama.org`, no API key                                        | SDK preset                   |
| ACL                | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`                                          | SDK preset, `ZamaConfig.sol` |
| Coprocessor        | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08`                                          | `ZamaConfig.sol`             |
| KMS verifier       | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB`                                          | SDK preset, `ZamaConfig.sol` |
| Input verifier     | `0xDd378841F0125656b97818d9d371e1027Df4c424`                                          | SDK preset                   |
| HCU limit          | `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E`                                          | Zama protocol registry       |
| Wrapper registry   | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43`; names this token, valid                 | SDK preset, read on chain    |
| Payroll test token | `cUSDCMock` `0xbD875FBC6048461f703691793049Da082CeF9e78`, 6 decimals                  | Zama token list              |
| Its underlying     | Mock USDC `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, open `mint(address, uint256)` | Zama token list, fork test   |

The app imports these from `@zama-fhe/sdk/chains`; this table is for people. `pnpm check:zama`
re-checks them against the live network.

- [x] Contracts deployed, relayer up, token matches the token list
- [x] Shield, confidential transfer and decryption, on a fork of live testnet state
- [x] The registry names the token; it is ERC-7984, rate 1 to 1, not paused, with no observers
- [x] The SDK encrypts, pays and decrypts on the live testnet, from Node.js and from a browser
- [x] Transactions on the testnet: [TESTNET_EVIDENCE.md](./TESTNET_EVIDENCE.md)
- [x] A payment with a real wallet extension, by the project owner
- [ ] The same on a phone

What to know before building on it:

- The BNB testnet preset verifies encryption keys against **Ethereum Sepolia**, so browsers also need
  to reach a Sepolia RPC (`ethereum-sepolia-rpc.publicnode.com` by default).
- Encryption took about 10 s for the first value and 6 s after that, so the interface shows each step.
- The Content Security Policy (`src/config/content-security.ts`) allows `'wasm-unsafe-eval'`, workers from
  `blob:`, both RPCs, the relayer and the S3 region where Zama keeps its keys. If `/v2/keyurl` ever names
  a bucket elsewhere, encrypting stops until the policy names it too.
- `@openzeppelin/confidential-contracts` 0.5.3 declares `@fhevm/solidity` 0.11.1. We override it with
  0.14.9, covered by `ToolchainCompatibility.t.sol`. Review this when OpenZeppelin releases 0.6.

## Services to connect

| Service               | Needed for                           | Status                                                                              |
| --------------------- | ------------------------------------ | ----------------------------------------------------------------------------------- |
| Supabase project      | Sign-in and all stored data          | Hosted project running                                                              |
| Test BNB              | Fees of every transaction            | The treasury wallet needs a little, from a faucet                                   |
| AI model provider     | The copilot's own words              | Needs `GROQ_API_KEY` (free) or `ANTHROPIC_API_KEY` (paid)                           |
| Hosting               | Public demo                          | Live at https://confpay.vercel.app                                                  |
| WalletConnect project | Phone wallets by code                | Optional: free ID from dashboard.reown.com                                          |
| Encryption key        | Agreed pay and documents             | Set at the host as `DATA_ENCRYPTION_KEY`                                            |
| Gmail                 | Email from an organisation's account | Optional: a Google client; Google's review is **not done** ([GMAIL.md](./GMAIL.md)) |
| Supabase's email      | Confirming an address without Gmail  | Needs your SMTP server to reach outsiders                                           |

## Main packages

| Package                                  | Version         | Used for                     |
| ---------------------------------------- | --------------- | ---------------------------- |
| `next`, `react`                          | 16.5.3, 19.3.1  | Application                  |
| `tailwindcss`, `radix-ui`                | 4.3.5, 1.9.1    | Interface                    |
| `motion`                                 | 15.0.3          | Interface animation          |
| `react-hook-form`, `zod`                 | 7.94.0, 4.6.7   | Forms, validation            |
| `@supabase/ssr`, `@supabase/supabase-js` | 0.12.7, 2.121.0 | Sessions, data               |
| `wagmi`, `viem`                          | 3.7.12, 2.58.15 | Wallet, sign-in message, EVM |
| `@walletconnect/ethereum-provider`       | 2.26.2          | WalletConnect                |
| `@zama-fhe/sdk`, `@zama-fhe/react-sdk`   | 3.10.0          | Encryption, decryption       |
| `@fhevm/solidity`, `@fhevm/forge`        | 0.14.9, 0.14.2  | Contracts, contract tests    |
| `@openzeppelin/confidential-contracts`   | 0.5.3           | ERC-7984                     |
| `recharts`                               | 3.11.3          | Charts                       |
| `@anthropic-ai/sdk`                      | 1.25.0          | AI copilot, optional         |
| `google-auth-library`                    | 11.4.1          | Connecting Gmail, optional   |

## Hackathon submission (closes 15 January 2027)

From [Zama's announcement](https://www.zama.org/post/zama-developer-program-mainnet-season-6-build-confidential-finance-on-bnb-chain):

- [ ] Working application on BNB Smart Chain testnet
- [ ] Contract and frontend code
- [ ] Demo deployed on a website
- [ ] Clear documentation
- [ ] 3-minute video
- [ ] Thread or article on X
- [ ] Submitted to the Zama track on HackQuest

Judged on use case, confidentiality design, functionality, UX and mainnet readiness.
