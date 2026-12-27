import { ArrowUpRight } from "lucide-react";
import { chain } from "@/blockchain/network";
import { cn } from "@/lib/utils";

/** A transaction anyone can look up. */
export function TransactionLink({ hash, className }: { hash: string; className?: string }) {
  return (
    <a
      href={`${chain.blockExplorers.default.url}/tx/${hash}`}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center gap-1 font-mono text-xs whitespace-nowrap text-accent-text underline underline-offset-4",
        className,
      )}
    >
      {hash.slice(0, 10)}…{hash.slice(-6)}
      <ArrowUpRight aria-hidden className="size-3" />
      <span className="sr-only">Opens the block explorer in a new tab</span>
    </a>
  );
}
