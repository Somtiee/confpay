import "server-only";
import { createPublicClient, http } from "viem";
import { chain, zamaChain } from "@/blockchain/network";
import { clientEnv } from "@/env/client";

const url = clientEnv.NEXT_PUBLIC_BNB_TESTNET_RPC_URL ?? zamaChain.network;

/** Reads BNB testnet from the server. It has no account, so it can never send anything. */
export const chainReader = createPublicClient({
  chain,
  transport: http(url, { timeout: 8_000, retryCount: 1 }),
});

/** The same, with many questions in one request: for reading long stretches of blocks. */
export const bulkReader = createPublicClient({
  chain,
  transport: http(url, { timeout: 12_000, retryCount: 1, batch: { batchSize: 50, wait: 5 } }),
});
