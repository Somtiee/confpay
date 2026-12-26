import { FlaskConical } from "lucide-react";
import { chain, payrollToken } from "@/blockchain/network";
import { Card, CardHeader } from "@/components/ui/card";

/** Which contracts money moves through. They are Zama's own; CONFPAY has none in between. */
export function TokenFacts({
  facts,
  className,
}: {
  facts: readonly { term: string; value: string; address?: boolean }[];
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader title="Token and network" hint="Zama's own contracts, with nothing in between" />
      <dl className="grid gap-x-8 px-5 pt-1 pb-4 text-sm md:grid-cols-2">
        {facts.map(({ term, value, address }) => (
          <div key={term} className="border-b py-3">
            <dt className="text-xs text-muted-foreground">{term}</dt>
            <dd className="mt-0.5">
              {address ? (
                <a
                  href={`${chain.blockExplorers.default.url}/address/${value}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs break-all underline underline-offset-4"
                >
                  {value}
                  <span className="sr-only"> on the block explorer, opens in a new tab</span>
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="flex gap-2.5 px-5 pb-5 text-sm text-muted-foreground">
        <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
        {payrollToken.symbol} is a mock that anyone can create for free. It is not a dollar and
        cannot be exchanged for one.
      </p>
    </Card>
  );
}
