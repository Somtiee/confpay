import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { Membership } from "@/features/access/access";
import { WorkspaceSwitcher } from "./workspace-switcher";

const switchWorkspace = vi.hoisted(() => vi.fn());
vi.mock("@/features/organisation/actions", () => ({ switchWorkspace }));

const paidBy = (name: string): Membership => ({
  organisationId: name,
  organisationName: name,
  role: "employee",
  workspace: "employee",
  organisationReady: true,
});
const runs = (name: string): Membership => ({
  ...paidBy(name),
  role: "owner",
  workspace: "employer",
});
const open = () => userEvent.click(screen.getByRole("button", { name: /switch workspace/ }));

it("offers someone with one employer a company of their own", async () => {
  render(<WorkspaceSwitcher current={paidBy("North")} memberships={[paidBy("North")]} />);
  await open();
  expect(screen.getByRole("menuitem", { name: "Create a company" })).toHaveAttribute(
    "href",
    "/onboarding/organisation",
  );
  expect(screen.queryByRole("group", { name: "Companies you run" })).not.toBeInTheDocument();
});

it("keeps being paid and running a company apart, also within one organisation", async () => {
  const memberships = [paidBy("North"), paidBy("South"), runs("North")];
  render(<WorkspaceSwitcher current={paidBy("North")} memberships={memberships} />);
  await open();
  const paid = within(screen.getByRole("group", { name: "Where you are paid" }));
  const own = within(screen.getByRole("group", { name: "Companies you run" }));
  expect(paid.getAllByRole("menuitemradio")).toHaveLength(2);
  expect(paid.getByRole("menuitemradio", { name: /North/ })).toBeChecked();
  expect(own.getByRole("menuitemradio", { name: /North/ })).not.toBeChecked();
  await userEvent.click(own.getByRole("menuitemradio", { name: /North/ }));
  expect(switchWorkspace).toHaveBeenCalledWith("North", "employer");
});

it("shows invitations that wait", async () => {
  const invitations = [{ id: "one", organisationName: "West", role: "contractor" as const }];
  render(
    <WorkspaceSwitcher
      current={paidBy("North")}
      memberships={[paidBy("North")]}
      invitations={invitations}
    />,
  );
  expect(screen.getByRole("button", { name: /invitations: 1/ })).toBeInTheDocument();
  await open();
  expect(screen.getByRole("menuitem", { name: /West/ })).toHaveAttribute("href", "/invite/one");
});
