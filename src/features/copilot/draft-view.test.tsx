import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { confirmProposal, discardProposal } from "./actions";
import type { Card } from "./cards";
import { DraftView } from "./draft-view";

vi.mock("./actions", () => ({ confirmProposal: vi.fn(), discardProposal: vi.fn() }));

const card: Extract<Card, { kind: "draft" }> = {
  kind: "draft",
  id: "proposal-1",
  name: "Weekly crew, 29 Jan 2027",
  payDate: "2027-01-29",
  reading: ["The next cycle of the schedule Weekly crew"],
  lines: [
    {
      id: "1",
      name: "Ada Quill",
      detail: "Editor",
      amount: "10.00 TEST",
      note: "",
      excluded: null,
    },
    { id: "2", name: "Ben Marsh", detail: "", amount: null, note: "", excluded: "Had not joined" },
  ],
  total: "10.00 TEST",
  included: 1,
  findings: [
    { code: "x", level: "error", who: "Ada Quill", what: "Has no wallet", why: "W", fix: "F" },
    { code: "y", level: "look", what: "More people than last time", why: "W", fix: "F" },
  ],
  schedule: "Every Friday",
};
const show = () => render(<DraftView card={card} organisationId="org-1" />);
const save = () => screen.getByRole("button", { name: "Save as draft" });

beforeEach(() => vi.clearAllMocks());

it("saves nothing until a person says so, and shows what they would save", () => {
  show();
  expect(confirmProposal).not.toHaveBeenCalled();
  expect(screen.getByText("Proposal, not saved")).toBeVisible();
  expect(screen.getByText(/approves nothing and pays nobody/)).toBeVisible();
  expect(screen.getByText("Had not joined")).toBeVisible();
  // Facts and what may be fine are apart.
  expect(screen.getByRole("region", { name: "Confirmed problems" })).toHaveTextContent("Ada Quill");
  expect(screen.getByRole("region", { name: "Worth a look" })).toHaveTextContent("More people");
});

it("says it is saved only when it was, and leads to the run", async () => {
  vi.mocked(confirmProposal).mockResolvedValue({ ok: true, data: { runId: "run-9" } });
  show();
  await userEvent.click(save());
  expect(confirmProposal).toHaveBeenCalledExactlyOnceWith("org-1", "proposal-1");
  expect(await screen.findByRole("link", { name: /Open the pay run/ })).toHaveAttribute(
    "href",
    "/app/employer/payroll/run-9",
  );
  expect(screen.queryByText("Proposal, not saved")).toBeNull();
});

it("says so when it was not, and can be tried again", async () => {
  vi.mocked(confirmProposal).mockResolvedValue({ ok: false, message: "Something changed since" });
  show();
  await userEvent.click(save());
  expect(await screen.findByRole("alert")).toHaveTextContent("Something changed since");
  expect(screen.getByText("Proposal, not saved")).toBeVisible();
  await waitFor(() => expect(save()).toBeEnabled());
});

it("can be thrown away", async () => {
  vi.mocked(discardProposal).mockResolvedValue({ ok: true, data: undefined });
  show();
  await userEvent.click(screen.getByRole("button", { name: "Discard" }));
  expect(await screen.findByText("Discarded. Nothing was saved.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Save as draft" })).toBeNull();
});
