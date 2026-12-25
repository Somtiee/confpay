import type { Metadata } from "next";

export const metadata: Metadata = { title: "Security and privacy" };

const visibility = [
  ["Payment amounts", "Encrypted", "The payer and the recipient"],
  ["Confidential token balances", "Encrypted", "The holder"],
  ["Paying and receiving wallet addresses", "Public", "Anyone"],
  ["When a payment was made, and in which token", "Public", "Anyone"],
  ["Amounts moved into or out of the confidential token", "Public", "Anyone"],
  [
    "Names, roles and other payroll records",
    "Not on-chain",
    "The person, their organisation and CONFPAY's operators",
  ],
] as const;

export default function SecurityPage() {
  return (
    <div className="py-10 lg:py-16">
      <h1 className="text-4xl">What stays private, and what does not</h1>
      <p className="mt-4 max-w-prose text-muted-foreground">
        CONFPAY uses the Zama Protocol, which lets a contract add and subtract encrypted numbers
        without decrypting them. That hides amounts. It does not hide that a payment took place.
      </p>
      <div
        className="mt-10 overflow-x-auto rounded-lg border"
        tabIndex={0}
        role="region"
        aria-label="Who can see what"
      >
        <table className="w-full min-w-[36rem] bg-surface text-left text-sm">
          <thead className="border-b">
            <tr>
              {["Information", "On the blockchain", "Who can read it"].map((heading) => (
                <th key={heading} scope="col" className="px-4 py-3 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {visibility.map(([information, onChain, readers]) => (
              <tr key={information}>
                <th scope="row" className="px-4 py-3 font-normal">
                  {information}
                </th>
                <td className="px-4 py-3">{onChain}</td>
                <td className="px-4 py-3 text-muted-foreground">{readers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="mt-12 max-w-prose space-y-4">
        <h2 className="text-xl">Keys stay with their owners</h2>
        <p className="text-muted-foreground">
          CONFPAY never asks for a private key or a recovery phrase. Payments and decryption
          requests are signed in your own wallet, and amounts are decrypted in your browser.
        </p>
        <h2 className="pt-4 text-xl">Testnet only</h2>
        <p className="text-muted-foreground">
          This is a demonstration on BNB Smart Chain testnet. It has not been audited, and it should
          not be used to pay real salaries.
        </p>
      </section>
    </div>
  );
}
