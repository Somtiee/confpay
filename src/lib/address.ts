/** Enough of an address to recognise it. Never use it to decide where money goes. */
export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

export const sameAddress = (a: string | null | undefined, b: string | null | undefined) =>
  a != null && b != null && a.toLowerCase() === b.toLowerCase();
