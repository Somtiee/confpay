import "server-only";
import {
  type Address,
  compactSignatureToSignature,
  type Hash,
  type Hex,
  isAddressEqual,
  parseCompactSignature,
  recoverAddress,
  serializeSignature,
  size,
} from "viem";
import { chainReader } from "@/server/chain";

export type WalletKind = "externally_owned" | "smart_contract";

/**
 * What kind of wallet signed, or null when the signature is not the wallet's.
 *
 * An ordinary wallet is checked here, without the network. Anything else is put to the wallet's own
 * contract on BNB testnet (ERC-1271, or ERC-6492 before it is deployed). Throws when the network
 * cannot be reached, because that says nothing about the signature.
 */
export async function signingWallet(
  address: Address,
  hash: Hash,
  signature: Hex,
): Promise<WalletKind | null> {
  const signer = await recoverAddress({ hash, signature: ordinary(signature) }).catch(() => null);
  if (signer && isAddressEqual(signer, address)) return "externally_owned";

  if (await chainReader.verifyHash({ address, hash, signature })) return "smart_contract";
  // viem also says no when the call never arrived. Ask something with a known answer to tell apart.
  await chainReader.getChainId();
  return null;
}

/** Ordinary signatures are 65 bytes. Some wallets send the compact form, which is 64 (EIP-2098). */
const ordinary = (signature: Hex): Hex =>
  size(signature) === 64
    ? serializeSignature(compactSignatureToSignature(parseCompactSignature(signature)))
    : signature;
