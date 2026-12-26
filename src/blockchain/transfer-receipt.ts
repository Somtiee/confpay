import { type Address, type Hex, isAddressEqual, type Log, parseEventLogs } from "viem";
import { payrollToken } from "./network.ts";
import { confidentialTokenAbi } from "./token-abi.ts";

export type ConfidentialTransfer = {
  /** Points at the encrypted amount that really moved. Reading it is not decrypting it. */
  encryptedAmount: Hex;
  logIndex: number;
};

/**
 * The payroll token's own record that `from` paid `to`, or null when the transaction holds none. The
 * amount in it is encrypted, so this proves who was paid and never how much.
 */
export function findTransfer(
  logs: Log[],
  { from, to }: { from: Address; to: Address },
): ConfidentialTransfer | null {
  const event = parseEventLogs({
    abi: confidentialTokenAbi,
    eventName: "ConfidentialTransfer",
    // Any contract can emit an event of this shape. Only the token's own count.
    logs: logs.filter(({ address }) => isAddressEqual(address, payrollToken.address)),
  }).find(({ args }) => isAddressEqual(args.from, from) && isAddressEqual(args.to, to));
  return event ? { encryptedAmount: event.args.amount, logIndex: event.logIndex } : null;
}
