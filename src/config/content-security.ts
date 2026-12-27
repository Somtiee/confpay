import { bscTestnet } from "@zama-fhe/sdk/chains";

type Settings = { rpcUrl?: string | undefined; walletConnect: boolean; development: boolean };

/**
 * Everywhere a page may load from or send to. Whatever is missing here is refused by the browser, which
 * leaves a script that slipped in few places to send what it reads.
 *
 * Scripts written into the page itself stay allowed: Next.js puts its data in them, and several
 * wallet extensions announce themselves that way. A nonce for each page would need every public page
 * to be made anew for each visitor.
 */
export function contentSecurityPolicy({ rpcUrl, walletConnect, development }: Settings) {
  const relay = walletConnect
    ? ["https://*.walletconnect.com", "https://*.walletconnect.org", "https://api.web3modal.org"]
    : [];
  const policy: Record<string, string[]> = {
    "default-src": ["'self'"],
    // The encryption library is WebAssembly.
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      "'wasm-unsafe-eval'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    // It encrypts in workers, some of which it makes itself.
    "worker-src": ["'self'", "blob:"],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Wallet extensions bring their icon as data.
    "img-src": ["'self'", "data:", "blob:", ...relay],
    "font-src": ["'self'", ...(walletConnect ? ["https://fonts.reown.com"] : [])],
    "connect-src": [
      "'self'",
      // The library reads modules it carries as data and blobs with fetch().
      "data:",
      "blob:",
      new URL(rpcUrl || bscTestnet.network).origin,
      new URL(bscTestnet.relayerUrl).origin,
      // Zama's public key files. Its relayer says which bucket they are in, and may name another one
      // tomorrow. Naming only today's would then stop every payment. The price: a script that slipped
      // in could still reach a bucket of its own there.
      "https://*.s3.eu-west-1.amazonaws.com",
      // Where the library compares the keys it encrypts with against Zama's own contracts.
      ...(bscTestnet.keyVerification
        ? [new URL(bscTestnet.keyVerification.chain.network).origin]
        : []),
      ...relay,
      ...(walletConnect ? ["wss://*.walletconnect.com", "wss://*.walletconnect.org"] : []),
      ...(development ? ["ws:"] : []),
    ],
    "frame-src": relay.length > 0 ? relay.slice(0, 2) : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    // Connecting a mailbox leads there, also from a page whose scripts have not loaded.
    "form-action": ["'self'", "https://accounts.google.com"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(policy)
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; ");
}
