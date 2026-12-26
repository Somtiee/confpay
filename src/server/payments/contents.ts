import "server-only";
import { type Address, encodeAbiParameters, type Hash, type Hex, keccak256 } from "viem";
import { chain, payrollToken } from "@/blockchain/network";

export type PaymentItem = { address: string; amount: bigint };

/**
 * One hash for exactly what is paid: the network, the token, the treasury, and each wallet with its
 * amount. It is what people approve and sign for. The salt keeps amounts from being guessed from it.
 */
export function hashContents(treasury: string, items: readonly PaymentItem[], salt: string): Hash {
  const ordered = items
    .map(({ address, amount }) => ({ to: address.toLowerCase() as Address, amount }))
    .sort((a, b) => (a.to < b.to ? -1 : 1));
  return keccak256(
    encodeAbiParameters(
      [
        { type: "uint256" },
        { type: "address" },
        { type: "address" },
        {
          type: "tuple[]",
          components: [
            { name: "to", type: "address" },
            { name: "amount", type: "uint64" },
          ],
        },
        { type: "bytes32" },
      ],
      [
        BigInt(chain.id),
        payrollToken.address,
        treasury.toLowerCase() as Address,
        ordered,
        salt as Hex,
      ],
    ),
  );
}
