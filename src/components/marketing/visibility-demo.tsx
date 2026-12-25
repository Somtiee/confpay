"use client";

import { ConfidentialAmount } from "@/components/confidential-amount";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const payments = [
  { name: "Amara Obi", address: "0x7a1c…04e2", amount: 4_250_000_000n },
  { name: "Jonas Weber", address: "0x19fb…c7d0", amount: 6_100_000_000n },
  { name: "Mei Tanaka", address: "0xe05d…81a9", amount: 3_875_500_000n },
];

const views = [
  {
    id: "public",
    tab: "Anyone",
    caption: "A block explorer shows that payments happened, and between which wallets.",
    canRead: () => false,
  },
  {
    id: "employer",
    tab: "Employer",
    caption: "The organisation can read every amount it paid.",
    canRead: () => true,
  },
  {
    id: "employee",
    tab: "Amara",
    caption: "Amara can read her own pay and nobody else's.",
    canRead: (index: number) => index === 0,
  },
];

/** The same pay run as three different viewers see it. */
export function VisibilityDemo() {
  return (
    <Card className="p-4 sm:p-6">
      <Tabs defaultValue="public">
        <p className="mb-3 text-sm font-medium">One pay run, as seen by</p>
        <TabsList aria-label="Viewer">
          {views.map(({ id, tab }) => (
            <TabsTrigger key={id} value={id}>
              {tab}
            </TabsTrigger>
          ))}
        </TabsList>
        {views.map(({ id, caption, canRead }) => (
          <TabsContent key={id} value={id}>
            <ul className="mt-4 divide-y">
              {payments.map(({ name, address, amount }, index) => (
                <li key={address} className="flex items-center justify-between gap-4 py-3.5">
                  <span className="min-w-0 truncate text-sm">
                    {id === "employer" || canRead(index) ? (
                      name
                    ) : (
                      <span className="font-mono">{address}</span>
                    )}
                  </span>
                  <ConfidentialAmount
                    className="text-sm"
                    symbol="cUSDC"
                    decimals={6}
                    value={canRead(index) ? { status: "revealed", amount } : { status: "sealed" }}
                  />
                </li>
              ))}
            </ul>
            <p className="mt-3 min-h-10 text-sm text-muted-foreground">{caption}</p>
          </TabsContent>
        ))}
      </Tabs>
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
        Illustration with invented people and amounts.
      </p>
    </Card>
  );
}
