import { type Address, getAddress, type Hex, isAddress, isHex, verifyMessage } from "viem";
import { isFresh, walletMessage, type WalletOwner } from "./message";

export type WalletProof = { address: string; issuedAt: string; signature: string };

/**
 * The checksummed address when the proof holds, or null. Covers ordinary wallets; a smart contract
 * wallet cannot sign this way.
 */
export async function verifyWalletProof(
  owner: WalletOwner,
  { address, issuedAt, signature }: WalletProof,
): Promise<Address | null> {
  if (!isAddress(address, { strict: false }) || !isHex(signature) || !isFresh(issuedAt)) {
    return null;
  }
  const valid = await verifyMessage({
    address,
    message: walletMessage(owner, issuedAt),
    signature: signature as Hex,
  }).catch(() => false);
  return valid ? getAddress(address) : null;
}
