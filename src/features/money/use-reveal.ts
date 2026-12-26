"use client";

import { useState } from "react";
import { moneyProblem, type Problem } from "@/blockchain/payment-problem";
import { useConfidentialWallet } from "@/blockchain/use-confidential-money";

/**
 * Whether this person has asked to see decrypted amounts here. Asking for the first time in a tab
 * takes one free signature; hiding takes nothing.
 */
export function useReveal() {
  const wallet = useConfidentialWallet();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const reveal = async (): Promise<boolean> => {
    setProblem(null);
    setAsking(true);
    try {
      if (!(await wallet.isUnlocked())) await wallet.unlock();
      setOpen(true);
      return true;
    } catch (error) {
      setProblem(moneyProblem(error));
      return false;
    } finally {
      setAsking(false);
    }
  };
  return { open, asking, problem, reveal, hide: () => setOpen(false) };
}
