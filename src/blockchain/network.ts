import { bscTestnet as zamaBscTestnet } from "@zama-fhe/sdk/chains";
import { bscTestnet } from "viem/chains";

/**
 * The only network CONFPAY runs on: BNB Smart Chain testnet, chain ID 97. Zama's contract addresses
 * and relayer URL come from the preset in its SDK, so they are never copied by hand.
 */
export const chain = bscTestnet;
export const zamaChain = zamaBscTestnet;

/**
 * Zama's test token on BNB testnet, an ERC-7984 wrapper around a mock USDC that anyone can mint.
 * Source: https://github.com/zama-ai/protocol-registry (tokenlist/bsc_testnet.tokenlist.json).
 * `pnpm check:zama` compares these values with that list and with the chain.
 */
export const payrollToken = {
  chainId: chain.id,
  address: "0xbD875FBC6048461f703691793049Da082CeF9e78",
  underlying: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
  symbol: "cUSDCMock",
  decimals: 6,
} as const;
