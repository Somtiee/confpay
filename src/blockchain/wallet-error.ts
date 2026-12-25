/** A wallet's failure, in words. Wallets nest the interesting error, so this looks at the causes too. */
export function walletError(error: unknown): { title: string; description: string } {
  const names: string[] = [];
  for (let at = error; at instanceof Error && names.length < 8; at = at.cause) {
    names.push(at.name);
    if ("code" in at && at.code === 4001) names.push("UserRejectedRequestError");
    if ("code" in at && at.code === -32002) names.push("ResourceUnavailableRpcError");
  }
  if (names.includes("UserRejectedRequestError")) {
    return { title: "Request declined", description: "You declined it in your wallet." };
  }
  if (names.includes("ResourceUnavailableRpcError")) {
    return {
      title: "Your wallet is already asking",
      description: "Open your wallet and answer the request that is waiting there.",
    };
  }
  if (names.includes("ConnectorNotFoundError") || names.includes("ProviderNotFoundError")) {
    return {
      title: "No wallet found",
      description: "Install a wallet such as MetaMask, then reload this page.",
    };
  }
  return {
    title: "Your wallet did not respond as expected",
    description: "Unlock it and try again.",
  };
}
