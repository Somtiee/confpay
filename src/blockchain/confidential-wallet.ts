import { UnshieldAlreadyFinalizedError, type ZamaSDK } from "@zama-fhe/sdk";
import type { Address, Hex, Log } from "viem";
import { payrollToken } from "./network.ts";
import { testMoneyAbi } from "./token-abi.ts";
import { type ConfidentialTransfer, findTransfer } from "./transfer-receipt.ts";

/** Where a confidential transfer is. Each one is reported when it really begins. */
export type TransferStep =
  { step: "encrypting" } | { step: "signing" } | { step: "confirming"; hash: Hex };

export type ShieldStep = "approving" | "shielding" | "confirming";
export type UnshieldStep = "encrypting" | "decrypting" | "finalising";

/**
 * Anyone may complete the second step of an unshield, and on the testnet someone sometimes does
 * before this wallet gets to it. The money arrives in the same place, so that is a success.
 */
async function finished(
  unshield: Promise<{ txHash: Hex }>,
  firstStep: () => Hex | undefined,
): Promise<Hex> {
  try {
    return (await unshield).txHash;
  } catch (error) {
    const hash = firstStep();
    if (hash && error instanceof UnshieldAlreadyFinalizedError) return hash;
    throw error;
  }
}

/**
 * Everything CONFPAY does with confidential money, for the wallet that is connected. It is the only
 * place that calls Zama's SDK to move or read it, and it uses the token as Zama deployed it: there
 * is no contract of ours in between. Whoever holds the wallet approves each transaction in it.
 *
 * It knows nothing about organisations or approvals. Callers settle those first, on the server.
 */
export function confidentialWallet(sdk: ZamaSDK) {
  const token = sdk.createWrappedToken(payrollToken.address);
  const testMoney = { address: payrollToken.underlying, abi: testMoneyAbi } as const;

  const decrypt = async (encryptedValue: Hex): Promise<bigint> => {
    const values = await sdk.decryption.decryptValues([
      { encryptedValue, contractAddress: payrollToken.address },
    ]);
    const value = values[encryptedValue];
    if (typeof value !== "bigint") throw new Error("The amount could not be decrypted");
    return value;
  };

  return {
    /** Whether this wallet has signed the request that lets this browser decrypt its amounts. */
    isUnlocked: () => sdk.permits.hasPermit([payrollToken.address]),
    /** Asks for that signature. It is free, covers this token only and expires. */
    unlock: () => sdk.permits.grantPermit([payrollToken.address]),
    /** Forgets the permission and every amount decrypted with it. */
    lock: () => sdk.permits.clear(),

    /** Test USDC outside the confidential token. Anyone can read this. */
    publicBalance: (owner: Address): Promise<bigint> =>
      sdk.provider.readContract({ ...testMoney, functionName: "balanceOf", args: [owner] }),
    /** Where the encrypted balance is kept. It changes with every transfer in or out. */
    encryptedBalance: (owner: Address): Promise<Hex> => token.confidentialBalanceOf(owner),
    /** Decrypts a balance. The network refuses unless `owner` is the connected wallet. */
    balance: (owner: Address): Promise<bigint> => token.balanceOf(owner),
    /** Decrypts the amount of one transfer this wallet sent or received. */
    transferredAmount: decrypt,

    async mintTestMoney(owner: Address, amount: bigint): Promise<Hex> {
      if (!sdk.signer) throw new Error("No wallet is connected");
      const hash = await sdk.signer.writeContract({
        ...testMoney,
        functionName: "mint",
        args: [owner, amount],
      });
      const { status } = await sdk.provider.waitForTransactionReceipt(hash);
      if (status !== "success") throw new Error("The test money was not created");
      return hash;
    },

    /** Public test USDC into confidential balance. The amount is public; what follows is not. */
    async shield(amount: bigint, onStep?: (step: ShieldStep) => void): Promise<Hex> {
      onStep?.("approving");
      const { txHash } = await token.shield(amount, {
        // Never an open-ended allowance: a mistake elsewhere could then cost no more than this.
        approvalStrategy: "exact",
        onApprovalSubmitted: () => onStep?.("shielding"),
        onShieldSubmitted: () => onStep?.("confirming"),
      });
      return txHash;
    },

    /** Confidential balance back into public test USDC. This publishes the amount. */
    async unshield(amount: bigint, onStep?: (step: UnshieldStep) => void): Promise<Hex> {
      onStep?.("encrypting");
      let unwrap: Hex | undefined;
      return finished(
        token.unshield(amount, {
          onUnwrapSubmitted: (hash) => {
            unwrap = hash;
            onStep?.("decrypting");
          },
          onFinalizing: () => onStep?.("finalising"),
        }),
        () => unwrap,
      );
    },
    /** An unshield that stopped between its two transactions, for instance because the tab closed. */
    pendingUnshield: () => token.getPendingUnshield(),
    async resumeUnshield(hash: Hex, onStep?: (step: UnshieldStep) => void): Promise<Hex> {
      onStep?.("decrypting");
      return finished(
        token.resumeUnshield(hash, { onFinalizing: () => onStep?.("finalising") }),
        () => hash,
      );
    },

    /**
     * Pays one person. Resolves once the network has recorded the transfer, which does not yet mean
     * the amount arrived: a transfer the balance cannot cover succeeds and moves nothing. Compare
     * `transferredAmount` with what was owed before calling anything paid.
     */
    async pay(
      { from, to, amount }: { from: Address; to: Address; amount: bigint },
      onStep?: (step: TransferStep) => void,
    ): Promise<{ hash: Hex } & ConfidentialTransfer> {
      onStep?.({ step: "encrypting" });
      const { txHash, receipt } = await token.confidentialTransfer(to, amount, {
        onEncryptComplete: () => onStep?.({ step: "signing" }),
        onTransferSubmitted: (hash) => onStep?.({ step: "confirming", hash }),
      });
      const logs = receipt.logs as Log[];
      const transfer = findTransfer(logs, { from, to });
      if (!transfer) throw new Error("The transaction holds no transfer to this person");
      // Speeding a transaction up in the wallet gives it another hash. Its log has the final one.
      return { hash: logs[0]?.transactionHash ?? txHash, ...transfer };
    },
  };
}

export type ConfidentialWallet = ReturnType<typeof confidentialWallet>;
