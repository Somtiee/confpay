import { matchZamaError, ZamaError, ZamaErrorCode } from "@zama-fhe/sdk";
import { walletError } from "./wallet-error";

export type Problem = {
  title: string;
  description: string;
  /** Set when shielding more is what solves it, for a screen that can lead there. */
  needsShielding?: true;
};

const problem = (title: string, description: string): Problem => ({ title, description });
const NOTHING_MOVED = "Nothing has moved.";

/**
 * What went wrong with confidential money, in words. Says whether anything moved only when that is
 * certain: a transaction whose result is unknown must never read like a failed one.
 */
export function moneyProblem(error: unknown): Problem {
  // The code only: a message can hold an amount or an address.
  if (error instanceof ZamaError) console.warn("[confidential]", error.code);
  // The SDK reports a wallet without gas money as a failed transaction.
  if (lacksGas(error)) return NO_GAS;
  return (
    matchZamaError(error, {
      SIGNING_REJECTED: () =>
        problem("Declined in your wallet", `You declined the request. ${NOTHING_MOVED}`),
      INSUFFICIENT_CONFIDENTIAL_BALANCE: () => ({
        ...problem(
          "Not enough confidential balance",
          `Public test USDC does not count until you shield it. ${NOTHING_MOVED}`,
        ),
        needsShielding: true,
      }),
      INSUFFICIENT_ERC20_BALANCE: () =>
        problem("Not enough test USDC", `This wallet holds less than that. ${NOTHING_MOVED}`),
      TRANSACTION_REVERTED: ({ cause }) =>
        cause === undefined
          ? problem(
              "The network refused the transaction",
              "It was recorded as failed. No tokens moved.",
            )
          : problem(
              "The transaction did not go through",
              "Check your wallet's activity before you try again.",
            ),
      TRANSACTION_REPLACED: () =>
        problem("The transaction was cancelled", "Another one took its place in your wallet."),
      TRANSACTION_OUTCOME_UNKNOWN: () =>
        problem(
          "The result is not known yet",
          "The transaction was sent, but the network did not answer in time. Do not send it again yet.",
        ),
      HCU_BLOCK_LIMIT_EXCEEDED: () =>
        problem(
          "The network is busy",
          "Too many encrypted transactions at once. Try again shortly.",
        ),
      NOT_ENTITLED: () =>
        problem(
          "This wallet may not open that amount",
          "Only the wallets that sent or received it can. The network refused.",
        ),
      NO_CIPHERTEXT: () =>
        problem(
          "The amount is not ready yet",
          "The network is still storing it. Try again shortly.",
        ),
      CHAIN_MISMATCH: () =>
        problem("Wrong network", "Switch your wallet to BNB Smart Chain testnet and try again."),
      WALLET_ACCOUNT_CHANGED: () =>
        problem("Your wallet switched accounts", "We stopped. Switch back and try again."),
      ENCRYPTION_FAILED: () =>
        problem(
          "The amount could not be encrypted",
          `Zama's service may be busy. ${NOTHING_MOVED}`,
        ),
      RELAYER_REQUEST_FAILED: () =>
        problem("Zama's service did not answer", "Try again in a moment."),
      DECRYPTION_FAILED: () => problem("The amount could not be opened", "Try again in a moment."),
      KEYPAIR_EXPIRED: () => problem("Your permission has expired", "Open the amount again."),
      INVALID_KEYPAIR: () => problem("Your permission has expired", "Open the amount again."),
      SIGNING_FAILED: ({ cause }) => walletError(cause),
      RPC_RATE_LIMITED: () => problem("The network is busy", "Wait a few seconds, then try again."),
      ERC20_READ_FAILED: () =>
        problem("We could not reach BNB testnet", `Try again in a moment. ${NOTHING_MOVED}`),
      BALANCE_CHECK_UNAVAILABLE: () =>
        problem("We could not check your balance", `Open it first. ${NOTHING_MOVED}`),
      ACL_PAUSED: () => problem("Zama has paused its testnet", `Try again later. ${NOTHING_MOVED}`),
      UNWRAP_NOT_MINED: () =>
        problem(
          "The first step is still on its way",
          "Wait a minute, then finish the unshield. Your money is safe.",
        ),
      _: (unknown) =>
        unknown instanceof ZamaError
          ? problem(
              "That did not finish",
              "Zama's service or the network got in the way. Check your balance before you try again.",
            )
          : walletError(unknown),
    }) ?? walletError(error)
  );
}

const NO_GAS = problem(
  "Not enough test BNB",
  "Network fees are paid in test BNB. Add a little to this wallet.",
);

function lacksGas(error: unknown): boolean {
  for (let at = error, depth = 0; at instanceof Error && depth < 8; at = at.cause, depth++) {
    if (/insufficient funds/i.test(at.message)) return true;
  }
  return false;
}

/** Whether whoever holds the wallet said no. */
export const wasDeclined = (error: unknown) =>
  error instanceof ZamaError && error.code === ZamaErrorCode.SigningRejected;

/** Whether it is certain that the transaction was never sent: declined, or no money for the fee. */
export const wasNotSent = (error: unknown) => wasDeclined(error) || lacksGas(error);

/** Zama's code for what happened, for our records. Never a message: one can hold an amount. */
export function problemCode(error: unknown): string | undefined {
  if (lacksGas(error)) return "no_gas";
  return error instanceof ZamaError ? error.code.toLowerCase() : undefined;
}

/** Whether another transaction took its place, so that it can never go through. */
export const wasCancelled = (error: unknown) =>
  error instanceof ZamaError && error.code === ZamaErrorCode.TransactionReplaced;
