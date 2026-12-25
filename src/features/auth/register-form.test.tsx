import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { registerAccount } from "./actions";
import { RegisterForm } from "./register-form";

vi.mock("./actions", () => ({ registerAccount: vi.fn() }));

beforeEach(() => {
  vi.mocked(registerAccount).mockReset();
});

async function submit(password: string) {
  const user = userEvent.setup();
  render(<RegisterForm />);
  await user.type(screen.getByLabelText("Your name"), "Ada Example");
  await user.type(screen.getByLabelText("Email"), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Create account" }));
}

it("refuses a short password without calling the server", async () => {
  await submit("short");
  expect(await screen.findByText("Use at least 10 characters")).toBeInTheDocument();
  expect(registerAccount).not.toHaveBeenCalled();
});

it("points to the confirmation email once the account exists", async () => {
  vi.mocked(registerAccount).mockResolvedValue({ ok: true, data: undefined });
  await submit("long enough password");
  expect(await screen.findByText(/Check your inbox at ada@example.com/)).toBeInTheDocument();
});

it("keeps the form and explains when registration is refused", async () => {
  vi.mocked(registerAccount).mockResolvedValue({ ok: false, message: "Try signing in instead." });
  await submit("long enough password");
  expect(await screen.findByRole("alert")).toHaveTextContent("Try signing in instead.");
  expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
});
