import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { signIn } from "./actions";
import { SignInForm } from "./sign-in-form";

vi.mock("./actions", () => ({ signIn: vi.fn() }));

beforeEach(() => {
  vi.mocked(signIn).mockReset();
});

async function submit(email: string, password: string) {
  const user = userEvent.setup();
  render(<SignInForm />);
  if (email) await user.type(screen.getByLabelText("Email"), email);
  if (password) await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

it("explains invalid fields without calling the server", async () => {
  await submit("not-an-email", "");
  expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
  expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Enter your password");
  expect(signIn).not.toHaveBeenCalled();
});

it("announces the server's message when sign-in is refused", async () => {
  vi.mocked(signIn).mockResolvedValue({ ok: false, message: "No match." });
  await submit("ada@example.com", "wrong");
  expect(await screen.findByRole("alert")).toHaveTextContent("No match.");
});

it("recovers when the server cannot be reached", async () => {
  vi.mocked(signIn).mockRejectedValue(new TypeError("Failed to fetch"));
  await submit("ada@example.com", "secret");
  expect(await screen.findByRole("alert")).toHaveTextContent(/Check your connection/);
  expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
});
