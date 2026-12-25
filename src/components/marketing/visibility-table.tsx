import { Eye, EyeOff, FileLock2 } from "lucide-react";
import { DataTable } from "@/components/ui/data-table";

const STATES = {
  encrypted: { label: "Encrypted", icon: EyeOff, className: "text-success" },
  public: { label: "Public", icon: Eye, className: "text-warning" },
  offChain: { label: "Not on-chain", icon: FileLock2, className: "text-muted-foreground" },
};

const ROWS: readonly { information: string; state: keyof typeof STATES; readers: string }[] = [
  { information: "Payment amounts", state: "encrypted", readers: "The payer and the recipient" },
  { information: "Confidential token balances", state: "encrypted", readers: "The holder" },
  { information: "Wallet addresses that pay and are paid", state: "public", readers: "Anyone" },
  {
    information: "When a payment was made, and in which token",
    state: "public",
    readers: "Anyone",
  },
  {
    information: "Amounts moved into or out of the confidential token",
    state: "public",
    readers: "Anyone",
  },
  {
    information: "Names, roles and organisation membership",
    state: "offChain",
    readers: "The person, their organisation's payroll team and CONFPAY's operators",
  },
  {
    information: "Salary figures an employer enters to prepare payroll",
    state: "offChain",
    readers: "The person, their organisation's payroll team and CONFPAY's operators",
  },
];

export function VisibilityTable() {
  return (
    <div className="rounded-lg border bg-surface shadow-raised [&_table]:text-base">
      <DataTable
        caption="Who can read what"
        rows={ROWS}
        rowKey={(row) => row.information}
        columns={[
          {
            id: "information",
            header: "Information",
            compact: "lead",
            cell: ({ information }) => <span className="font-medium">{information}</span>,
          },
          {
            id: "state",
            header: "On the blockchain",
            compact: "detail",
            cell: ({ state }) => {
              const { label, icon: Icon, className } = STATES[state];
              return (
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <Icon aria-hidden className={`size-4 ${className}`} />
                  {label}
                </span>
              );
            },
          },
          {
            id: "readers",
            header: "Who can read it",
            compact: "detail",
            cell: ({ readers }) => <span className="text-muted-foreground">{readers}</span>,
          },
        ]}
      />
    </div>
  );
}
