/** One thing that has to be true before anything is sent. */
export type Check = { id: string; label: string; ok: boolean; detail: string };

export type PaymentReadiness = {
  /** What the server looked up just now, in its records and on chain. */
  checks: Check[];
  /** How many people are still to be paid. */
  payments: number;
  /** In wei, as text. Null when it could not be estimated. The wallet shows the real fee. */
  fee: { each: string; total: string; held: string } | null;
  /** The treasury has never held any confidential money. */
  neverFunded: boolean;
};
