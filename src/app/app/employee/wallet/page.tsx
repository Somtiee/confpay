import { ArrowUpRight, Hourglass, KeyRound, Network, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { chain } from "@/blockchain/network";
import { NetworkIndicator } from "@/blockchain/network-status";
import { ConfidentialProvider } from "@/blockchain/providers";
import { PageHeading } from "@/components/page-heading";
import { SettingsSection } from "@/components/settings-section";
import { Card, CardHeader } from "@/components/ui/card";
import { PagedList } from "@/components/ui/paged-list";
import { StatusBadge } from "@/components/ui/status-badge";
import { employeeModules } from "@/config/modules";
import { employersOf } from "@/features/access/access";
import { HoldingsPanel } from "@/features/money/holdings-panel";
import { PayoutWallet, SignInWallets } from "@/features/wallets/own-wallets";
import { getOwnWallets, getPayoutHistory, getPayoutWallet } from "@/features/wallets/queries";
import { getOwnEmployments } from "@/features/workforce/queries";
import { sameAddress } from "@/lib/address";
import { formatDate, formatDateTime } from "@/lib/format-date";
import { requireWorkspace } from "@/server/auth/session";

const { wallet: page } = employeeModules;

export const metadata: Metadata = { title: page.label };

export default async function WalletPage() {
  const { session } = await requireWorkspace("employee");
  const [wallets, payout, history, records] = await Promise.all([
    getOwnWallets(session.userId),
    getPayoutWallet(session.userId),
    getPayoutHistory(session.userId),
    getOwnEmployments(),
  ]);
  const identity = wallets.find(({ address }) => sameAddress(address, session.wallet));
  const destination = wallets.find(({ address }) => sameAddress(address, payout));
  const employers = employersOf(session.memberships).map((employer) => ({
    ...employer,
    approved: records.find(({ organisation_id }) => organisation_id === employer.id)
      ?.payout_approved,
  }));

  return (
    <>
      <PageHeading title={page.label}>
        Where your pay goes. Connecting a wallet in your browser never changes it: only you can,
        below.
      </PageHeading>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="Where you are paid" />
          <div className="space-y-4 px-5 pt-3 pb-5 text-sm">
            {payout ? (
              <>
                <Address address={payout} />
                <StatusBadge
                  tone={destination ? "success" : "warning"}
                  icon={destination ? ShieldCheck : Hourglass}
                >
                  {destination?.verifiedAt
                    ? `Proved yours ${formatDate(destination.verifiedAt)}`
                    : "Not proved with a signature"}
                </StatusBadge>
                <ul className="space-y-2 border-t pt-4">
                  {employers.map(({ id, name, approved }) => (
                    <li key={id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">{name}</span>
                      {approved === undefined ? (
                        <StatusBadge>Nothing on record</StatusBadge>
                      ) : approved ? (
                        <StatusBadge tone="success">Can pay you here</StatusBadge>
                      ) : (
                        <StatusBadge tone="warning" icon={Hourglass}>
                          Has to approve it
                        </StatusBadge>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-muted-foreground">
                You cannot be paid until you choose a wallet, below.
              </p>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Your identity here" />
          <div className="space-y-4 px-5 pt-3 pb-5 text-sm">
            <Address address={session.wallet} />
            <p className="flex gap-3 text-muted-foreground">
              <KeyRound aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                You are signed in with this wallet
                {identity?.verifiedAt ? `, verified ${formatDate(identity.verifiedAt)}` : ""}. It
                can be another one than you are paid to.
              </span>
            </p>
            <div className="flex gap-3 border-t pt-4 text-muted-foreground">
              <Network aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                You are paid on {chain.name}. Your wallet now:
                <NetworkIndicator className="mt-1 text-foreground" />
              </span>
            </div>
          </div>
        </Card>
      </div>

      {payout ? (
        <div className="mt-4">
          <ConfidentialProvider>
            <HoldingsPanel
              address={payout}
              name="the wallet you are paid to"
              title="What it holds"
              mayShield={false}
            />
          </ConfidentialProvider>
        </div>
      ) : null}

      <div className="mt-10">
        <SettingsSection
          title="Change where you are paid"
          description="Add the new wallet, prove it is yours with a free signature, then choose it. Your employers see the change, and may have to approve it first."
        >
          <PayoutWallet wallets={wallets} saved={payout} />
        </SettingsSection>
        <SettingsSection
          title="Every change so far"
          description="Kept as a record. Nobody can edit it."
        >
          <ChangeHistory history={history} />
        </SettingsSection>
        <SettingsSection
          title="Sign-in wallets"
          description="Any of these signs you in. A second one keeps you from being locked out if you lose the first. Only you can see this list."
        >
          <SignInWallets wallets={wallets} current={session.wallet} />
        </SettingsSection>
      </div>
    </>
  );
}

const Address = ({ address }: { address: string }): ReactNode => (
  <a
    href={`${chain.blockExplorers.default.url}/address/${address}`}
    target="_blank"
    rel="noreferrer"
    className="block font-mono text-xs break-all underline underline-offset-4"
  >
    {address}
    <ArrowUpRight aria-hidden className="ml-0.5 inline size-3.5 max-sm:hidden" />
    <span className="sr-only"> on the block explorer, opens in a new tab</span>
  </a>
);

const ChangeHistory = ({ history }: { history: Awaited<ReturnType<typeof getPayoutHistory>> }) =>
  history.length === 0 ? (
    <p className="text-sm text-muted-foreground">You have not chosen a wallet yet.</p>
  ) : (
    <PagedList size={5} className="divide-y text-sm *:first:pt-0">
      {history.map(({ id, address, from, until, verifiedAt }) => (
        <li key={id} className="py-3">
          <p className="font-mono text-xs break-all">{address}</p>
          <p className="mt-1 text-muted-foreground">
            {until
              ? `From ${formatDateTime(from)} to ${formatDateTime(until)}`
              : `Since ${formatDateTime(from)}`}
            {verifiedAt ? `. Proved ${formatDate(verifiedAt)}` : ""}
          </p>
        </li>
      ))}
    </PagedList>
  );
