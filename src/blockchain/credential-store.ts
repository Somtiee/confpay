import type { GenericStorage } from "@zama-fhe/sdk";

/*
 * Where Zama's SDK keeps what it needs between calls. Its default is IndexedDB, in the clear, for a
 * month: the key that opens someone's salary, and the salaries it opened. Here all of that lives in
 * memory, so it is gone when the tab is closed or reloaded, or on signing out. The price is one free
 * signature per visit.
 *
 * The exception is an unshield caught between its two transactions. That is a public transaction
 * hash, and losing it would strand the money, so it is kept in localStorage.
 */
const memory = new Map<string, unknown>();
const isUnfinishedUnshield = (key: string) => key.startsWith("zama:pending-unshield");

export const credentialStore: GenericStorage = {
  async get<T>(key: string) {
    if (!isUnfinishedUnshield(key)) return (memory.get(key) as T | undefined) ?? null;
    const saved = localStorage.getItem(key);
    return saved === null ? null : (JSON.parse(saved) as T);
  },
  async set(key, value) {
    if (isUnfinishedUnshield(key)) localStorage.setItem(key, JSON.stringify(value));
    else memory.set(key, value);
  },
  async delete(key) {
    if (isUnfinishedUnshield(key)) localStorage.removeItem(key);
    else memory.delete(key);
  },
};

/** Drops every key, permission and decrypted amount held by this tab. */
export const forgetDecrypted = () => memory.clear();
