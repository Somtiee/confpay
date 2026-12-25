import { DataTable } from "@/components/ui/data-table";
import { ConfidentialAmount } from "./confidential-amount";
import { type PaymentStatus, PaymentStatusBadge } from "./payment-status";
import { Person } from "./person";

export type Payment = {
  id: string;
  name: string;
  role: string;
  type: "Employee" | "Contractor";
  address: string;
  amount: bigint;
  status: PaymentStatus;
};

/** `audience` "public" shows what a block explorer would: wallets and outcomes, no names or pay. */
export function PaymentsTable({
  caption,
  payments,
  audience,
  symbol,
  decimals,
}: {
  caption: string;
  payments: readonly Payment[];
  audience: "organisation" | "public";
  symbol: string;
  decimals: number;
}) {
  const isPublic = audience === "public";

  return (
    <DataTable
      caption={caption}
      rows={payments}
      rowKey={(payment) => payment.id}
      columns={[
        {
          id: "recipient",
          header: "Recipient",
          compact: "lead",
          cell: ({ name, role, address }) => (
            <span className="flex h-9 items-center">
              {isPublic ? (
                <span className="font-mono text-[0.8125rem]">{address}</span>
              ) : (
                <Person name={name} detail={role} />
              )}
            </span>
          ),
        },
        {
          id: "type",
          header: "Type",
          compact: "hidden",
          cell: ({ type }) => (
            <span className="text-muted-foreground">{isPublic ? "Not on-chain" : type}</span>
          ),
        },
        {
          id: "status",
          header: "Status",
          compact: "trail",
          cell: ({ status }) => <PaymentStatusBadge status={status} />,
        },
        {
          id: "amount",
          header: "Amount",
          align: "end",
          compact: "trail",
          cell: ({ amount }) => (
            <ConfidentialAmount
              symbol={symbol}
              decimals={decimals}
              value={isPublic ? { status: "sealed" } : { status: "revealed", amount }}
              className="font-medium"
            />
          ),
        },
      ]}
    />
  );
}
