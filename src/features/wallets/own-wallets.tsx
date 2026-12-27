"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { WalletSigner } from "@/blockchain/wallet-signer";
import { ActionButton } from "@/components/action-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { sameAddress, shortAddress } from "@/lib/address";
import {
  linkWallet,
  prepareLink,
  removeWallet,
  setPayoutWallet,
  setPrimaryWallet,
} from "./actions";
import type { OwnWallet } from "./queries";

/** The wallets that sign someone in. */
export function SignInWallets({ wallets, current }: { wallets: OwnWallet[]; current: string }) {
  return (
    <div className="space-y-5">
      <ul className="divide-y *:first:pt-0">
        {wallets.map(({ id, address, primary, contract }) => {
          const inUse = sameAddress(address, current);
          return (
            <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <p className="basis-full font-mono text-xs break-all">{address}</p>
              {inUse ? <Badge>Signed in now</Badge> : null}
              {primary ? <Badge>Primary</Badge> : null}
              {contract ? <Badge>Contract wallet</Badge> : null}
              {!primary || !inUse ? (
                <div className="ml-auto flex">
                  {!primary ? (
                    <ActionButton
                      variant="ghost"
                      size="sm"
                      action={setPrimaryWallet.bind(null, id)}
                      pendingLabel="Saving…"
                      aria-label={`Make ${shortAddress(address)} primary`}
                    >
                      Make primary
                    </ActionButton>
                  ) : null}
                  {!inUse ? (
                    <ActionButton
                      variant="ghost"
                      size="sm"
                      action={removeWallet.bind(null, id)}
                      pendingLabel="Removing…"
                      aria-label={`Remove ${shortAddress(address)}`}
                    >
                      Remove
                    </ActionButton>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <AddWallet wallets={wallets} />
    </div>
  );
}

function AddWallet({ wallets }: { wallets: OwnWallet[] }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus aria-hidden /> Add a wallet
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Add a wallet"
        description="It will be able to sign in to this account. Add only a wallet that is yours."
      >
        <WalletSigner
          label="Add this wallet"
          prepare={prepareLink}
          submit={linkWallet}
          onDone={() => {
            setOpen(false);
            toast({ tone: "success", title: "Wallet added" });
          }}
          known={wallets.map(({ address }) => address)}
          knownNote="This one is already on your account. Switch to another account in your wallet and it will appear here."
        />
      </DialogContent>
    </Dialog>
  );
}

/** Where someone is paid: a choice among wallets they have verified, never assumed for them. */
export function PayoutWallet({ wallets, saved }: { wallets: OwnWallet[]; saved: string | null }) {
  const unverified = saved && !wallets.some(({ address }) => sameAddress(address, saved));
  return (
    <div className="space-y-5">
      {unverified ? (
        <div className="rounded-md bg-muted px-4 py-3 text-sm">
          <p className="font-medium">Saved earlier</p>
          <p className="font-mono text-xs break-all text-muted-foreground">{saved}</p>
          <p className="mt-1 text-muted-foreground">
            Add this wallet to your account to confirm it, or choose another below.
          </p>
        </div>
      ) : null}
      <ul className="divide-y *:first:pt-0">
        {wallets.map(({ id, address }) => {
          const chosen = sameAddress(address, saved);
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <p className="min-w-0 flex-1 basis-56 font-mono text-xs break-all">{address}</p>
              {chosen ? (
                <Badge>You are paid here</Badge>
              ) : saved ? (
                <ChangePayoutWallet id={id} from={saved} to={address} />
              ) : (
                <ActionButton
                  variant="outline"
                  size="sm"
                  action={setPayoutWallet.bind(null, id)}
                  pendingLabel="Saving…"
                  aria-label={`Be paid here, ${shortAddress(address)}`}
                >
                  Be paid here
                </ActionButton>
              )}
            </li>
          );
        })}
      </ul>
      <AddWallet wallets={wallets} />
    </div>
  );
}

/** Money goes there and cannot be called back, so a change is read over before it is made. */
function ChangePayoutWallet({ id, from, to }: { id: string; from: string; to: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Be paid here, ${shortAddress(to)}`}>
          Be paid here
        </Button>
      </DialogTrigger>
      <DialogContent title="Change where you are paid?">
        <dl className="space-y-3 text-sm">
          {[
            ["From", from],
            ["To", to],
          ].map(([term, address]) => (
            <div key={term} className="rounded-md bg-muted px-4 py-3">
              <dt className="text-xs text-muted-foreground">{term}</dt>
              <dd className="font-mono text-xs break-all">{address}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>Your employers see the change, and may have to approve it before they pay you.</li>
          <li>It counts for payments prepared from now on. Those already sent do not change.</li>
          <li>
            One that is prepared and not sent yet is stopped, not redirected. Your employer prepares
            it again.
          </li>
        </ul>
        <ActionButton
          variant="accent"
          className="mt-6 w-full"
          action={setPayoutWallet.bind(null, id)}
          pendingLabel="Saving…"
          onDone={() => {
            setOpen(false);
            toast({ tone: "success", title: "Your pay wallet was changed" });
          }}
        >
          Change it
        </ActionButton>
      </DialogContent>
    </Dialog>
  );
}
