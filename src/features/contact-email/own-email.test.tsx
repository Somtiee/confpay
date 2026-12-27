import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";

vi.mock("./actions", () => ({
  saveEmail: vi.fn(),
  confirmCode: vi.fn(),
  confirmWithGoogle: vi.fn(),
  removeEmail: vi.fn(),
}));

import { OwnEmail } from "./own-email";

const show = (email: string | null, outcome?: string) => (
  <ToastProvider>
    <OwnEmail
      email={email}
      place="welcome"
      ways={{ google: true, mailbox: "Acme" }}
      outcome={outcome}
    />
  </ToastProvider>
);
const google = () => screen.queryByRole("button", { name: "Confirm with Google" });
const code = () => screen.queryByRole("button", { name: "Email me a code" });

it("stops offering ways to confirm once the address is confirmed", async () => {
  const { rerender } = render(show(null));
  expect(google()).toBeVisible();
  expect(code()).toBeVisible();

  rerender(show("ada@example.com", "confirmed"));
  expect(screen.getByText("Your email is confirmed")).toBeVisible();
  expect(google()).toBeNull();
  expect(code()).toBeNull();

  await userEvent.click(screen.getByRole("button", { name: "Change" }));
  expect(google()).toBeVisible();
  expect(screen.getByRole("textbox", { name: "New address" })).toBeVisible();
  // Changed: back to the address alone.
  rerender(show("new@example.com"));
  expect(screen.getByText("new@example.com")).toBeVisible();
  expect(google()).toBeNull();
});

it("says why an address could not be changed at Google", () => {
  render(show("ada@example.com", "taken"));
  expect(screen.getByRole("alert")).toHaveTextContent("That address cannot be used here");
});
