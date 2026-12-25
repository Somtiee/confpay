export type WalletOwner = { kind: "organisation" | "person"; id: string };

const MAX_AGE_MS = 10 * 60 * 1000;

/**
 * What the wallet signs to show that its holder means to link it. It names the owner, so a signature
 * cannot be used for another account, and the time, so an old one is worthless.
 */
export function walletMessage(owner: WalletOwner, issuedAt: string) {
  return [
    "Link this wallet to CONFPAY.",
    "",
    "This is only a signature. It costs nothing and moves no funds.",
    "",
    `Owner: ${owner.kind} ${owner.id}`,
    `Issued at: ${issuedAt}`,
  ].join("\n");
}

export function isFresh(issuedAt: string, now = Date.now()) {
  const age = now - Date.parse(issuedAt);
  // A little slack for clocks that run ahead of ours.
  return age > -60_000 && age < MAX_AGE_MS;
}
