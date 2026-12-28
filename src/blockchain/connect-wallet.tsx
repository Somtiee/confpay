"use client";

import { ChevronRight, LoaderCircle, QrCode, Wallet } from "lucide-react";
import { useState } from "react";
import { type Connector, useConnect, useConnectors } from "wagmi";
import { Alert } from "@/components/ui/alert";
import { walletError } from "./wallet-error";

/** The wallets this browser has, or ways to get to one. */
export function ConnectWallet() {
  const connectors = useConnectors();
  const connect = useConnect();
  const [chosen, setChosen] = useState<string | null>(null);

  // A wallet may announce itself more than once, as MetaMask does. It is still one wallet.
  const found = connectors.filter(
    ({ type, id }, i) =>
      type === "injected" && id !== "injected" && connectors.findIndex((c) => c.id === id) === i,
  );
  // Older wallets do not announce themselves. They are only offered when nothing else is there.
  const unnamed =
    found.length === 0 && "ethereum" in window
      ? connectors.filter(({ id }) => id === "injected")
      : [];
  const byPhone = connectors.filter(({ type }) => type === "walletConnect");
  const options = [...found, ...unnamed, ...byPhone];
  const error = connect.error ? walletError(connect.error) : null;

  return (
    <div className="space-y-4">
      {error ? (
        <Alert role="alert" variant="danger">
          <p className="font-medium">{error.title}</p>
          <p>{error.description}</p>
        </Alert>
      ) : null}
      {options.length > 0 ? (
        <ul className="space-y-2" aria-label="Wallets">
          {options.map((connector) => {
            const pending = connect.isPending && chosen === connector.uid;
            return (
              <li key={connector.uid}>
                <button
                  type="button"
                  disabled={connect.isPending}
                  onClick={() => {
                    setChosen(connector.uid);
                    // No chain is asked for: a signature needs none, and some wallets lack testnets.
                    connect.mutate({ connector });
                  }}
                  className="group flex min-h-15 w-full items-center gap-3 rounded-md border border-input/50 bg-surface px-4 py-3 text-left transition-colors hover:border-accent focus-visible:border-accent disabled:cursor-wait disabled:opacity-60"
                >
                  <WalletIcon connector={connector} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{nameOf(connector)}</span>
                    <span className="block text-sm text-muted-foreground">
                      {pending ? "Continue in your wallet…" : describe(connector)}
                    </span>
                  </span>
                  {pending ? (
                    <LoaderCircle
                      aria-hidden
                      className="size-4 animate-spin text-muted-foreground"
                    />
                  ) : (
                    <ChevronRight
                      aria-hidden
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {found.length + unnamed.length === 0 ? <GetWallet /> : null}
    </div>
  );
}

const nameOf = ({ id, name, type }: Connector) =>
  type === "walletConnect" ? "WalletConnect" : id === "injected" ? "Browser wallet" : name;

const describe = ({ type }: Connector) =>
  type === "walletConnect" ? "Scan a code with a wallet on your phone" : "Found in this browser";

function WalletIcon({ connector }: { connector: Connector }) {
  if (connector.icon) {
    // A data URI from the wallet itself. As an image it cannot run scripts.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={connector.icon} alt="" className="size-8 shrink-0 rounded-sm" />;
  }
  const Icon = connector.type === "walletConnect" ? QrCode : Wallet;
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted">
      <Icon aria-hidden className="size-4" />
    </span>
  );
}

/** On a phone, wallets open websites in their own browser. On a computer they are extensions. */
function GetWallet() {
  const { href, host, pathname, search } = window.location;
  const phone = window.matchMedia("(pointer: coarse)").matches;
  const links = phone
    ? [
        {
          name: "Open in MetaMask",
          // https://docs.metamask.io/metamask-connect/evm/guides/metamask-exclusive/use-deeplinks/
          href: `https://link.metamask.io/dapp/${host}${pathname}${search}`,
        },
        {
          name: "Open in Trust Wallet",
          // https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
          href: `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(href)}`,
        },
      ]
    : [
        { name: "Get MetaMask", href: "https://metamask.io/download" },
        { name: "Get Trust Wallet", href: "https://trustwallet.com/download" },
      ];

  return (
    <div className="rounded-md bg-muted p-4 text-sm">
      <p className="font-medium">
        {phone ? "Continue in your wallet app" : "No wallet found in this browser"}
      </p>
      <p className="mt-1 text-muted-foreground">
        {phone
          ? "It opens this page in the wallet's own browser, where you can connect."
          : "Install one, create or import an account in it, then reload this page."}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {links.map(({ name, href: link }) => (
          <li key={name}>
            <a
              href={link}
              {...(phone ? {} : { target: "_blank", rel: "noreferrer" })}
              className="inline-flex h-11 items-center rounded-md border bg-surface px-4 font-medium transition-colors hover:border-input"
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
