import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  saveEmail: vi.fn(),
  confirmCode: vi.fn(),
  confirmWithGoogle: vi.fn(),
}));
vi.mock("./actions", () => actions);

import { AddEmail } from "./add-email";

beforeEach(() => {
  vi.resetAllMocks();
});
const google = () => screen.queryByRole("button", { name: "Confirm with Google" });
const typed = () => screen.queryByRole("textbox", { name: "Email address" });

it("offers Google or a code, and takes the code", async () => {
  actions.saveEmail.mockResolvedValue({ ok: true, data: "code" });
  actions.confirmCode.mockResolvedValueOnce({ ok: false, message: "That code is not right." });
  actions.confirmCode.mockResolvedValueOnce({ ok: true, data: undefined });
  render(<AddEmail place="welcome" ways={{ google: true, mailbox: "Acme" }} />);
  expect(google()).toBeVisible();
  await userEvent.type(typed()!, "ada@example.com");
  await userEvent.click(screen.getByRole("button", { name: "Email me a code" }));

  expect(await screen.findByRole("status")).toHaveTextContent("ada@example.com");
  const code = screen.getByRole("textbox", { name: "Code from the email" });
  await userEvent.type(code, "k7mp");
  await userEvent.click(screen.getByRole("button", { name: "Confirm code" }));
  expect(await screen.findByText("Enter the 8 characters from the email")).toBeVisible();
  expect(actions.confirmCode).not.toHaveBeenCalled();

  await userEvent.type(code, "-4q2x");
  await userEvent.click(screen.getByRole("button", { name: "Confirm code" }));
  expect(await screen.findByText("That code is not right.")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Confirm code" }));
  expect(actions.confirmCode).toHaveBeenLastCalledWith({ code: "k7mp-4q2x" });
});

it("does not offer a code that nobody could send", () => {
  render(<AddEmail place="welcome" ways={{ google: true, mailbox: null }} />);
  expect(google()).toBeVisible();
  expect(typed()).toBeNull();
  expect(screen.getByText(/once your organisation has connected/)).toBeVisible();
});

it("keeps to typing on a site without Google", () => {
  render(<AddEmail place="account" ways={{ google: false, mailbox: null }} />);
  expect(google()).toBeNull();
  expect(typed()).toBeVisible();
});

it("says what went wrong at Google", () => {
  render(<AddEmail place="account" ways={{ google: true, mailbox: null }} outcome="declined" />);
  expect(screen.getByRole("alert")).toHaveTextContent("You did not allow it at Google");
});
