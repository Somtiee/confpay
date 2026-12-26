/**
 * One confidential payment on the live BNB Smart Chain testnet, from start to finish, through the
 * same service the app uses: `pnpm acceptance:testnet <keys.json>`.
 *
 * The file holds private keys of throwaway test wallets as { employer, employee, colleague,
 * outsider } and belongs outside this repository. Only the employer needs test BNB, about 0.005.
 * Everything printed happened: each line is a transaction, a decryption or a refusal just now.
 */
import { readFileSync } from "node:fs";
import { createConfig } from "@zama-fhe/sdk/viem";
import { type GenericStorage, NotEntitledError, ZamaSDK } from "@zama-fhe/sdk";
import { node } from "@zama-fhe/sdk/node";
import {
  type Address,
  createPublicClient,
  createWalletClient,
  type Hex,
  http,
  numberToHex,
  parseAbi,
  parseUnits,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { confidentialWallet } from "../src/blockchain/confidential-wallet.ts";
import { chain, payrollToken, zamaChain } from "../src/blockchain/network.ts";
import { aclAbi, confidentialTokenAbi } from "../src/blockchain/token-abi.ts";
import { formatTokenAmount } from "../src/lib/token-amount.ts";

const ROLES = ["employer", "employee", "colleague", "outsider"] as const;
type Role = (typeof ROLES)[number];

const [, , keysFile] = process.argv;
if (!keysFile) throw new Error("Name the file that holds the test keys");
const keys = JSON.parse(readFileSync(keysFile, "utf8")) as Record<Role, Hex>;

const rpcUrl = process.env.NEXT_PUBLIC_BNB_TESTNET_RPC_URL || zamaChain.network;
const transport = http(rpcUrl);
const publicClient = createPublicClient({ chain, transport });

/** Each person has their own SDK and storage, as they would have their own browser. */
function person(role: Role) {
  const account = privateKeyToAccount(keys[role]);
  const values = new Map<string, unknown>();
  const sdk = new ZamaSDK(
    createConfig({
      chains: [{ ...zamaChain, network: rpcUrl }],
      publicClient,
      walletClient: createWalletClient({ account, chain, transport }),
      storage: {
        get: async (key) => (values.get(key) ?? null) as never,
        set: async (key, value) => void values.set(key, value),
        delete: async (key) => void values.delete(key),
      } satisfies GenericStorage,
      relayers: { [zamaChain.id]: node() },
    }),
  );
  return { role, address: account.address, sdk, wallet: confidentialWallet(sdk) };
}
const people = Object.fromEntries(ROLES.map((role) => [role, person(role)])) as Record<
  Role,
  ReturnType<typeof person>
>;
const { employer, employee, colleague, outsider } = people;

const money = (value: string) => parseUnits(value, payrollToken.decimals);
const shown = (amount: bigint) => formatTokenAmount(amount, payrollToken.decimals);
const link = (hash: Hex) => `${chain.blockExplorers.default.url}/tx/${hash}`;
const log = (label: string, detail: unknown = "") => console.log(`ok    ${label}`, detail);

function expect(condition: unknown, label: string, detail: unknown = "") {
  if (!condition) throw new Error(`FAILED: ${label} ${String(detail)}`);
  log(label, detail);
}
async function refused(
  label: string,
  attempt: Promise<unknown>,
  by?: new (...args: never) => Error,
) {
  const outcome = await attempt.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  if ("value" in outcome)
    throw new Error(`FAILED: ${label} was allowed (${String(outcome.value)})`);
  const { error } = outcome;
  if (by && !(error instanceof by)) throw error;
  log(`refused: ${label}`, error instanceof Error ? error.name : "");
}

console.log(`\n${new Date().toISOString()}`);
for (const { role, address } of Object.values(people)) console.log(`      ${role}: ${address}`);

expect((await publicClient.getChainId()) === 97, "network is BNB Smart Chain testnet, chain 97");
const gas = await publicClient.getBalance({ address: employer.address });
expect(gas > 0n, "employer has test BNB for gas", gas);

// Money in -----------------------------------------------------------------------------------
const before = {
  employer: await employer.wallet.balance(employer.address),
  employee: await employee.wallet.balance(employee.address),
};
log("confidential balances before", {
  employer: shown(before.employer),
  employee: shown(before.employee),
});
log(
  "test USDC created",
  link(await employer.wallet.mintTestMoney(employer.address, money("1000"))),
);
log("shielded 600.00", link(await employer.wallet.shield(money("600"))));
expect(
  (await employer.wallet.balance(employer.address)) === before.employer + money("600"),
  "employer decrypts their own balance",
);

// The payment --------------------------------------------------------------------------------
const amount = money("250.75");
const steps: string[] = [];
const payment = await employer.wallet.pay(
  { from: employer.address, to: employee.address, amount },
  ({ step }) => steps.push(step),
);
expect(steps.join() === "encrypting,signing,confirming", "payment steps", steps.join(" > "));
log("confidential payment", link(payment.hash));
expect(
  (await employer.wallet.transferredAmount(payment.encryptedAmount)) === amount,
  "employer decrypts what they sent",
  shown(amount),
);
expect(
  (await employer.wallet.balance(employer.address)) === before.employer + money("600") - amount,
  "employer balance went down by it",
);
expect(
  (await employee.wallet.transferredAmount(payment.encryptedAmount)) === amount,
  "employee decrypts what they received",
  shown(amount),
);
expect(
  (await employee.wallet.balance(employee.address)) === before.employee + amount,
  "employee balance went up by it",
);

// Who may not look ---------------------------------------------------------------------------
const reads: [string, Promise<unknown>][] = [
  ["employee reading the employer's balance", employee.wallet.balance(employer.address)],
  ["employer reading the employee's balance", employer.wallet.balance(employee.address)],
  ["colleague reading the employee's balance", colleague.wallet.balance(employee.address)],
  ["colleague reading the payment", colleague.wallet.transferredAmount(payment.encryptedAmount)],
  ["outsider reading the payment", outsider.wallet.transferredAmount(payment.encryptedAmount)],
  ["outsider reading the employer's balance", outsider.wallet.balance(employer.address)],
];
for (const [, attempt] of reads) {
  attempt.catch(() => {});
}
for (const [label, attempt] of reads) await refused(label, attempt, NotEntitledError);

const allowed = async (handle: Hex, account: Address) =>
  publicClient.readContract({
    address: zamaChain.aclContractAddress,
    abi: aclAbi,
    functionName: "persistAllowed",
    args: [handle, account],
  });
const permissions = Object.fromEntries(
  await Promise.all(
    ROLES.map(async (role) => [role, await allowed(payment.encryptedAmount, people[role].address)]),
  ),
);
expect(
  JSON.stringify(permissions) ===
    JSON.stringify({ employer: true, employee: true, colleague: false, outsider: false }),
  "access control contract, on this amount",
  permissions,
);

// Transfers that must not work ---------------------------------------------------------------
await refused(
  "paying more than the balance",
  employer.wallet.pay({ from: employer.address, to: employee.address, amount: money("999999") }),
);
const encrypted = await employer.sdk.encrypt({
  values: [{ value: money("1"), type: "euint64" }],
  contractAddress: payrollToken.address,
  userAddress: employer.address,
});
const transferAbi = parseAbi([
  "function confidentialTransfer(address,bytes32,bytes) returns (bytes32)",
]);
const simulate = (account: Address, proof: Hex) =>
  publicClient.simulateContract({
    account,
    address: payrollToken.address,
    abi: transferAbi,
    functionName: "confidentialTransfer",
    args: [colleague.address, encrypted.encryptedValues[0]!, proof],
  });
await simulate(employer.address, encrypted.inputProof);
log("the network accepts the employer's encrypted input");
await refused(
  "the same input sent by someone else",
  simulate(employee.address, encrypted.inputProof),
);
const lastByte = encrypted.inputProof.endsWith("00") ? "01" : "00";
await refused(
  "an altered proof",
  simulate(employer.address, `${encrypted.inputProof.slice(0, -2)}${lastByte}` as Hex),
);

// What everyone can see ----------------------------------------------------------------------
const [transaction, receipt] = await Promise.all([
  publicClient.getTransaction({ hash: payment.hash }),
  publicClient.getTransactionReceipt({ hash: payment.hash }),
]);
const publicBytes = [
  transaction.input,
  ...receipt.logs.flatMap(({ topics, data }) => [...topics, data]),
]
  .join("")
  .toLowerCase();
expect(
  transaction.from.toLowerCase() === employer.address.toLowerCase(),
  "sender is public",
  transaction.from,
);
expect(
  transaction.input.toLowerCase().includes(employee.address.slice(2).toLowerCase()),
  "recipient is public",
  employee.address,
);
expect(
  !publicBytes.includes(numberToHex(amount).slice(2)),
  `the amount (${numberToHex(amount)}) is nowhere in the transaction or its events`,
);
log("what is published instead", payment.encryptedAmount);
log("block and time are public", receipt.blockNumber);

// Money out ----------------------------------------------------------------------------------
const publicBefore = await employer.wallet.publicBalance(employer.address);
log("unshielded 50.00", link(await employer.wallet.unshield(money("50"))));
expect(
  (await employer.wallet.publicBalance(employer.address)) === publicBefore + money("50"),
  "anyone can read the unshielded amount",
);
expect((await employer.wallet.pendingUnshield()) === null, "no unshield is left unfinished");

const observers = await publicClient.readContract({
  address: payrollToken.address,
  abi: confidentialTokenAbi,
  functionName: "observerCount",
});
expect(observers === 0n, "nobody has been given sight of every balance on the token");
const left = await publicClient.getBalance({ address: employer.address });
log("gas spent, in wei of test BNB", gas - left);
for (const { sdk } of Object.values(people)) sdk.terminate();
console.log("\nEvery step passed.");
process.exit(0);
