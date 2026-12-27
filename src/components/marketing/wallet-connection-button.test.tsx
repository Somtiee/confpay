import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { visitorScript } from "@/features/visitor/visitor";
import { VisitorProvider } from "@/features/visitor/visitor-provider";
import { WalletConnectionButton } from "./wallet-connection-button";

vi.mock("@/features/auth/actions", () => ({ signOut: vi.fn() }));

const answers = (answer: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(answer));
const show = () =>
  render(
    <VisitorProvider>
      <WalletConnectionButton />
    </VisitorProvider>,
  );
const ada = { wallet: `0x${"a".repeat(40)}`, name: "Ada", organisation: "Acme" };

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.returning;
});

it("leads a visitor to connect, and someone signed in back to their dashboard", async () => {
  answers(async () => Response.json(ada));
  show();
  expect(await screen.findByRole("link", { name: "Open dashboard" })).toHaveAttribute(
    "href",
    "/app",
  );

  // Signed out in another tab, then back to this one.
  answers(async () => Response.json(null));
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  expect(await screen.findByRole("link", { name: "Connect wallet" })).toHaveAttribute(
    "href",
    "/sign-in",
  );
});

it("asks someone without an organisation to finish", async () => {
  answers(async () => Response.json({ ...ada, organisation: null }));
  show();
  expect(await screen.findByRole("link", { name: "Finish setting up" })).toBeVisible();
});

it("holds the button back only for a browser that was signed in, until the answer is there", async () => {
  const beforePaint = () => new Function(visitorScript)();
  beforePaint();
  expect(document.documentElement).not.toHaveAttribute("data-returning");

  localStorage.setItem("confpay-signed-in", "1");
  beforePaint();
  expect(document.documentElement).toHaveAttribute("data-returning");
  answers(async () => Response.json(null));
  show();
  await vi.waitFor(() => expect(document.documentElement).not.toHaveAttribute("data-returning"));
  expect(localStorage.getItem("confpay-signed-in")).toBeNull();
});

it("never leaves the button hidden when the server cannot be asked", async () => {
  localStorage.setItem("confpay-signed-in", "1");
  answers(() => Promise.reject(new Error("offline")));
  show();
  await vi.waitFor(() =>
    expect(screen.getByRole("link", { name: "Connect wallet" })).not.toHaveAttribute("data-way-in"),
  );
});
