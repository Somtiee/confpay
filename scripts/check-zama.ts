/**
 * Checks the live services CONFPAY depends on: `pnpm check:zama`. Read-only, needs no keys.
 * Exits with 1 when anything it depends on is missing or has moved.
 */
import { createPublicClient, erc20Abi, http, isAddressEqual } from "viem";
import { chain, payrollToken, zamaChain } from "../src/blockchain/network.ts";
import {
  aclAbi,
  confidentialTokenAbi,
  ERC7984_INTERFACE,
  registryAbi,
} from "../src/blockchain/token-abi.ts";

const client = createPublicClient({
  chain,
  transport: http(process.env.NEXT_PUBLIC_BNB_TESTNET_RPC_URL || zamaChain.network),
});

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const checks: Record<string, () => Promise<string>> = {
  "RPC serves chain 97": async () => {
    const id = await client.getChainId();
    if (id !== chain.id) throw new Error(`got chain ${id}`);
    return `block ${await client.getBlockNumber()}`;
  },
  "Zama contracts are deployed": async () => {
    const addresses = [
      zamaChain.aclContractAddress,
      zamaChain.kmsContractAddress,
      zamaChain.inputVerifierContractAddress,
      zamaChain.registryAddress,
    ];
    for (const address of addresses) {
      if (!(await client.getCode({ address }))) throw new Error(`no code at ${address}`);
    }
    return `${addresses.length} contracts`;
  },
  "Relayer serves encryption keys": async () => {
    await fetchJson(`${zamaChain.relayerUrl}/v2/keyurl`);
    return zamaChain.relayerUrl;
  },
  "Payroll token matches the chain": async () => {
    const token = { address: payrollToken.address } as const;
    const [symbol, decimals, underlying] = await Promise.all([
      client.readContract({ ...token, abi: erc20Abi, functionName: "symbol" }),
      client.readContract({ ...token, abi: erc20Abi, functionName: "decimals" }),
      client.readContract({ ...token, abi: confidentialTokenAbi, functionName: "underlying" }),
    ]);
    if (
      symbol !== payrollToken.symbol ||
      decimals !== payrollToken.decimals ||
      !isAddressEqual(underlying, payrollToken.underlying)
    ) {
      throw new Error(`chain reports ${symbol}, ${decimals} decimals, underlying ${underlying}`);
    }
    return `${symbol}, ${decimals} decimals`;
  },
  "Payroll token is Zama's registered wrapper": async () => {
    const registry = { address: zamaChain.registryAddress, abi: registryAbi } as const;
    const [[found, address], valid] = await Promise.all([
      client.readContract({
        ...registry,
        functionName: "getConfidentialTokenAddress",
        args: [payrollToken.underlying],
      }),
      client.readContract({
        ...registry,
        functionName: "isConfidentialTokenValid",
        args: [payrollToken.address],
      }),
    ]);
    if (!found || !valid || !isAddressEqual(address, payrollToken.address)) {
      throw new Error(`the registry names ${address}, valid: ${valid}`);
    }
    return zamaChain.registryAddress;
  },
  "Payroll token is confidential, 1 to 1 and running": async () => {
    const token = { address: payrollToken.address, abi: confidentialTokenAbi } as const;
    const [erc7984, rate, paused] = await Promise.all([
      client.readContract({
        ...token,
        functionName: "supportsInterface",
        args: [ERC7984_INTERFACE],
      }),
      client.readContract({ ...token, functionName: "rate" }),
      client.readContract({ ...token, functionName: "paused" }),
    ]);
    if (!erc7984 || rate !== 1n || paused) {
      throw new Error(`ERC-7984: ${erc7984}, rate: ${rate}, paused: ${paused}`);
    }
    return "ERC-7984, rate 1";
  },
  // The token's owner can appoint observers who may decrypt every balance and payment.
  "Nobody may observe every balance": async () => {
    const [observers, owner] = await Promise.all([
      client.readContract({
        address: payrollToken.address,
        abi: confidentialTokenAbi,
        functionName: "observerCount",
      }),
      client.readContract({
        address: payrollToken.address,
        abi: confidentialTokenAbi,
        functionName: "owner",
      }),
    ]);
    if (observers !== 0n) throw new Error(`${observers} observers can decrypt everything`);
    return `0 observers, token owned by ${owner}`;
  },
  "Access control names its executor": async () => {
    const executor = await client.readContract({
      address: zamaChain.aclContractAddress,
      abi: aclAbi,
      functionName: "getFHEVMExecutorAddress",
    });
    if (!(await client.getCode({ address: executor }))) throw new Error(`no code at ${executor}`);
    return executor;
  },
  "Payroll token is in Zama's token list": async () => {
    const list = JSON.stringify(await fetchJson(zamaChain.tokenListUrl)).toLowerCase();
    if (!list.includes(payrollToken.address.toLowerCase())) throw new Error("not listed");
    return "listed";
  },
};

const results = await Promise.allSettled(Object.values(checks).map((check) => check()));
Object.keys(checks).forEach((name, index) => {
  const result = results[index]!;
  if (result.status === "fulfilled") {
    console.log(`ok    ${name} (${result.value})`);
  } else {
    const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
    console.error(`FAIL  ${name}: ${reason.split("\n")[0]}`);
    process.exitCode = 1;
  }
});
